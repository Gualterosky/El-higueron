import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgRole,
  pgTable,
  text,
  timestamp,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import { DEFAULT_OPENING_HOURS, DEFAULT_SEASON, DEFAULT_SITE_PRICES } from "@/lib/site-settings/types"
import type { ReservationComboLine } from "@/lib/reservas/types"
import type { SavedNight } from "@/lib/clima/types"

/**
 * Better Auth core tables + app roles.
 * Flow: edit schema â†’ pnpm db:generate â†’ pnpm db:migrate (or pnpm db:push while prototyping)
 *
 * EVERY table ends with `appUserAccess()` and `.enableRLS()`; tests/db/security.test.ts fails
 * without them. Without the policy the site (app_user) sees the table empty.
 */

/** The role the site connects with (migration 0045, section 24.3 of system_architecture.md).
 *  It already exists: drizzle-kit does not create it. */
const appUser = pgRole("app_user").existing()

/** app_user reads and writes every row. Who may see what is decided in the code: the site
 *  uses one role for every visitor, so the database does not know who is browsing. */
const appUserAccess = () =>
  pgPolicy("app_user_todo", {
    as: "permissive",
    for: "all",
    to: appUser,
    using: sql`true`,
    withCheck: sql`true`,
  })

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  phoneNumber: text("phone_number").unique(),
  phoneNumberVerified: boolean("phone_number_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  role: text("role").notNull().default("visitante"),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  banned: boolean("banned").notNull().default(false),
  // Required by the admin plugin of Better Auth 1.7 (migration 0039): without them nobody can sign in.
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
  // Second sign-in step (twoFactor plugin, migration 0043). Required for administrators.
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
}, () => [appUserAccess()]).enableRLS()

/** Authenticator app of an account (section 33). Written only by the Better Auth twoFactor
 *  plugin. `secret` and `backupCodes` are encrypted with BETTER_AUTH_SECRET: changing that
 *  secret makes every second step stop working. */
export const twoFactor = pgTable("two_factor", {
  id: text("id").primaryKey(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  // false while the person has scanned the code but not typed one yet.
  verified: boolean("verified").notNull().default(true),
  failedVerificationCount: integer("failed_verification_count").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
}, () => [appUserAccess()]).enableRLS()

/** Unified contact/lead identity. One row per canonical email or phone;
 *  rows are merged when the same person is identified through both channels. */
export const contact = pgTable("contact", {
  id: text("id").primaryKey(),
  email: text("email").unique(),
  phone: text("phone").unique(),
  name: text("name"),
  emailVerified: boolean("email_verified").notNull().default(false),
  phoneVerified: boolean("phone_verified").notNull().default(false),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  source: text("source").notNull().default("unknown"),
  firstSeenAt: timestamp("first_seen_at").notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
  submissionCount: integer("submission_count").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("contact_user_id_idx").on(table.userId),
  // Order of the paginated /admin/contactos list.
  index("contact_last_seen_at_idx").on(table.lastSeenAt),
  appUserAccess(),
]).enableRLS()

/** One-time codes sent by email. `target` is the email the code was sent to.
 *  `contactId` is not used. See lib/auth/email-codes.ts. Phones: `phoneVerification`. */
export const contactVerification = pgTable("contact_verification", {
  id: text("id").primaryKey(),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  channel: text("channel").notNull(), // "email"
  purpose: text("purpose").notNull(), // EmailCodePurpose
  target: text("target").notNull(),
  tokenHash: text("token_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("contact_verification_target_idx").on(table.target, table.purpose, table.createdAt),
  appUserAccess(),
]).enableRLS()

/**
 * A phone waiting for the team (system_architecture.md 35). The person sends `code` by
 * WhatsApp to the business number; staff or an administrator checks in the panel that
 * it came from `phone` and marks it. The code is kept readable: the panel shows it, and
 * the proof is the sender of the message, which a person checks.
 *
 * - purpose: "registro" | "cuenta" | "perfil" | "recuperar" (PhoneRequestPurpose).
 * - status: "pending" | "verified" | "rejected" | "reverted". Pending ones expire after 7 days (expirePendingPhoneRequests); no attempts.
 * - userId: null only for a recovery of a phone that no account can recover.
 * - previousPhone(+Verified): "perfil" only, the phone the account had when verified,
 *   so "Revert" can give it back.
 * - passwordChangedAt: "recuperar" only, when the new password was set.
 */
export const phoneVerification = pgTable("phone_verification", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(),
  phone: text("phone").notNull(),
  code: text("code").notNull(),
  locale: text("locale").notNull().default("es"),
  status: text("status").notNull().default("pending"),
  previousPhone: text("previous_phone"),
  previousPhoneVerified: boolean("previous_phone_verified"),
  reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at"),
  rejectReason: text("reject_reason"),
  note: text("note"),
  revertedBy: text("reverted_by").references(() => user.id, { onDelete: "set null" }),
  revertedAt: timestamp("reverted_at"),
  revertReason: text("revert_reason"),
  passwordChangedAt: timestamp("password_changed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("phone_verification_status_idx").on(table.status, table.createdAt),
  index("phone_verification_user_idx").on(table.userId, table.createdAt),
  index("phone_verification_phone_idx").on(table.phone, table.purpose),
  // One request waits per phone: the team never sees two people asking for the same number.
  uniqueIndex("phone_verification_pending_idx").on(table.phone).where(sql`${table.status} = 'pending'`),
  appUserAccess(),
]).enableRLS()

/** Versioned proof of an affirmative privacy choice, linked to the submitted row.
 *  A logical reference is used because submissions live in several tables. */
export const privacyConsent = pgTable("privacy_consent", {
  id: text("id").primaryKey(),
  subjectType: text("subject_type").notNull(),
  subjectId: text("subject_id").notNull(),
  purpose: text("purpose").notNull(),
  policyVersion: text("policy_version").notNull(),
  acceptedAt: timestamp("accepted_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("privacy_consent_once_idx").on(table.subjectType, table.subjectId, table.purpose, table.policyVersion),
  appUserAccess(),
]).enableRLS()

/** Things the administrators must see in the panel (/admin/errores). Today one kind:
 *  "account_locked", an account that reached the limit of sign-in attempts
 *  (lib/auth/security-alerts.ts). `readAt` null = not seen yet. */
export const securityAlert = pgTable("security_alert", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  readAt: timestamp("read_at"),
}, (table) => [
  index("security_alert_read_idx").on(table.readAt, table.createdAt),
  index("security_alert_user_idx").on(table.userId, table.kind, table.createdAt),
  appUserAccess(),
]).enableRLS()

/** The language an account chose ("es" | "en"), so it follows the person to other devices.
 *  Its own table, not a column of `user`: Better Auth reads every column of `user`, and a
 *  missing migration would then break every sign-in. Written by lib/auth/locale-preference-actions.ts. */
export const userPreference = pgTable("user_preference", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  locale: text("locale").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  // Better Auth 1.7 admin plugin (migration 0039). The site never impersonates anyone.
  impersonatedBy: text("impersonated_by"),
}, (table) => [
  index("session_user_id_idx").on(table.userId),
  appUserAccess(),
]).enableRLS()

/** A name the person gives to one of their open sessions ("Motorola 24"), shown before the
 *  browser and system in "My profile" (section 27.3 of system_architecture.md). Its own table
 *  and not a column of `session`: Better Auth reads every column of `session`, so nobody could
 *  sign in until the migration is applied. It goes away with its session. */
export const sessionLabel = pgTable("session_label", {
  sessionId: text("session_id")
    .primaryKey()
    .references(() => session.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  check("session_label_length", sql`char_length(${table.label}) between 1 and 40`),
  appUserAccess(),
]).enableRLS()

/** Accounts that their owner closed. A row with `cancelledAt` was recovered in time.
 *  Its own table and not a column of `user`: Better Auth reads every column of `user`,
 *  so nobody could sign in until the migration is applied. */
export const accountClosure = pgTable("account_closure", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  requestedAt: timestamp("requested_at").notNull(),
  deleteAt: timestamp("delete_at").notNull(),
  cancelledAt: timestamp("cancelled_at"),
  locale: text("locale").notNull().default("es"),
}, (table) => [
  index("account_closure_delete_at_idx").on(table.deleteAt),
  appUserAccess(),
]).enableRLS()

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("account_user_id_idx").on(table.userId),
  appUserAccess(),
]).enableRLS()

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("verification_identifier_idx").on(table.identifier),
  appUserAccess(),
]).enableRLS()

/** Singleton site configuration (id = "default"). */
export const siteSettings = pgTable("site_settings", {
  id: text("id").primaryKey(),
  maintenanceMode: boolean("maintenance_mode").notNull().default(false),
  season: text("season").notNull().default(DEFAULT_SEASON),
  climbingPrice: integer("climbing_price").notNull().default(DEFAULT_SITE_PRICES.climbing),
  campingPrice: integer("camping_price").notNull().default(DEFAULT_SITE_PRICES.camping),
  // Parking per vehicle for the whole stay (migration 0036).
  parkingCarPrice: integer("parking_car_price").notNull().default(DEFAULT_SITE_PRICES.parkingCar),
  parkingMotorcyclePrice: integer("parking_motorcycle_price").notNull().default(DEFAULT_SITE_PRICES.parkingMotorcycle),
  campingCapacityPerNight: integer("camping_capacity_per_night"),
  // Pending camping requests older than this are released. null = never.
  pendingReservationHours: integer("pending_reservation_hours"),
  // Booking rules of the web form (migration 0041), read apart by lib/reservas/rules.ts.
  // Longer stays are arranged by WhatsApp.
  maxOnlineNights: integer("max_online_nights").notNull().default(7),
  // How many days ahead an arrival can be asked for (also checked by claim_camping_nights).
  maxAdvanceDays: integer("max_advance_days").notNull().default(180),
  // A pending request of this many people or more is a group. null = no group rule.
  groupSize: integer("group_size").default(15),
  // Hours a group request waits before its places are released. null = like any other.
  groupPendingHours: integer("group_pending_hours").default(24),
  hideEscalada: boolean("hide_escalada").notNull().default(false),
  hideMuro: boolean("hide_muro").notNull().default(false),
  hideBoulder: boolean("hide_boulder").notNull().default(false),
  hideCamping: boolean("hide_camping").notNull().default(false),
  hideEquipos: boolean("hide_equipos").notNull().default(false),
  hideVisita: boolean("hide_visita").notNull().default(false),
  hideGaleria: boolean("hide_galeria").notNull().default(false),
  hideReservas: boolean("hide_reservas").notNull().default(false),
  hideComunidad: boolean("hide_comunidad").notNull().default(false),
  // Pages still in draft: hidden until the admin turns them on.
  hideHistoria: boolean("hide_historia").notNull().default(true),
  hideTalleres: boolean("hide_talleres").notNull().default(true),
  hideEvento: boolean("hide_evento").notNull().default(true),
  // Pages that were always on: visible until the admin turns them off (migration 0034).
  hideElLugar: boolean("hide_el_lugar").notNull().default(false),
  hideTarifas: boolean("hide_tarifas").notNull().default(false),
  hideLogo: boolean("hide_logo").notNull().default(false),
  hideFormulario: boolean("hide_formulario").notNull().default(false),
  // Park opening hours, "HH:MM" (migration 0035). Weekends include public holidays.
  weekdayOpen: text("weekday_open").notNull().default(DEFAULT_OPENING_HOURS.weekdays.open),
  weekdayClose: text("weekday_close").notNull().default(DEFAULT_OPENING_HOURS.weekdays.close),
  weekendOpen: text("weekend_open").notNull().default(DEFAULT_OPENING_HOURS.weekends.open),
  weekendClose: text("weekend_close").notNull().default(DEFAULT_OPENING_HOURS.weekends.close),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

/** Singleton news/announcement pop-up shown on the public site (id = "default"). */
export const siteAnnouncement = pgTable("site_announcement", {
  id: text("id").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  titleEs: text("title_es").notNull().default(""),
  titleEn: text("title_en").notNull().default(""),
  subtitleEs: text("subtitle_es").notNull().default(""),
  subtitleEn: text("subtitle_en").notNull().default(""),
  bodyEs: text("body_es").notNull().default(""),
  bodyEn: text("body_en").notNull().default(""),
  ctaLabelEs: text("cta_label_es").notNull().default(""),
  ctaLabelEn: text("cta_label_en").notNull().default(""),
  ctaUrl: text("cta_url").notNull().default(""),
  ctaNewTab: boolean("cta_new_tab").notNull().default(false),
  imageUrl: text("image_url").notNull().default(""),
  imageAlt: text("image_alt").notNull().default(""),
  startsAt: timestamp("starts_at"),
  endsAt: timestamp("ends_at"),
  frequency: text("frequency").notNull().default("once"),
  delaySeconds: integer("delay_seconds").notNull().default(2),
  version: integer("version").notNull().default(1),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

/** Climb ascent posts submitted from individual route pages (or from the
 *  aggregated /muro form, which can tag zero or several routes at once). */
export const climbPost = pgTable("climb_post", {
  id: text("id").primaryKey(),
  authorName: text("author_name").notNull(),
  ascentDate: text("ascent_date").notNull(),
  // Legacy single-route field, kept for backward compatibility with rows created
  // before the multi-route selector (2026-09): mirrors routeIds[0], or "" when
  // the post was submitted from /muro without picking any route.
  routeId: text("route_id").notNull(),
  // Full set of routes the visitor tagged (0..n). Ids match MURO_ROUTES, with an
  // optional "-<subLevel>" suffix (e.g. "MBS14-5.9"). Null/empty = no route tagged.
  routeIds: text("route_ids").array(),
  comment: text("comment").notNull(),
  contactInfo: text("contact_info").notNull(),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
  rating: integer("rating").notNull(),
  // "incident" | "review" | "tip" | "question" (legacy rows may still say "suggestion",
  // normalized to "review" by lib/posts/shared.ts::normalizePostCategory)
  category: text("category").notNull().default("review"),
  // Only set when category = "incident": "low" | "medium" | "high" | "critical"
  urgencyLevel: text("urgency_level"),
  status: text("status").notNull().default("pending"),
  socialMediaUrl: text("social_media_url"),
  mediaUrls: text("media_urls").array(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("climb_post_route_id_idx").on(table.routeId),
  index("climb_post_status_idx").on(table.status),
  index("climb_post_contact_id_idx").on(table.contactId),
  appUserAccess(),
]).enableRLS()

/** Anonymous chatbot conversation sessions (one per browser). */
export const chatSession = pgTable("chat_session", {
  id: text("id").primaryKey(),
  locale: text("locale").notNull().default("es"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  // Order of the paginated /admin/chatbot list.
  index("chat_session_updated_at_idx").on(table.updatedAt),
  appUserAccess(),
]).enableRLS()

/** Individual message pairs saved from chatbot conversations. */
export const chatMessage = pgTable("chat_message", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => chatSession.id, { onDelete: "cascade" }),
  userMessage: text("user_message").notNull(),
  botResponse: text("bot_response").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("chat_message_session_id_idx").on(table.sessionId),
  appUserAccess(),
]).enableRLS()

/** Reservation requests submitted through the booking form. */
export const reservation = pgTable("reservation", {
  id: text("id").primaryKey(),
  type: text("type").notNull(), // "camping" | "escalada"
  name: text("name").notNull(),
  contactInfo: text("contact_info").notNull(),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
  numberOfPeople: integer("number_of_people").notNull(),
  arrivalDate: text("arrival_date").notNull(),
  departureDate: text("departure_date"),
  mayStayExtra: boolean("may_stay_extra").notNull().default(false),
  notes: text("notes"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  // Camping form fields (null on legacy rows). `contactInfo` keeps email ?? phone.
  nights: integer("nights"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  tentCount: integer("tent_count").notNull().default(0),
  entryPricePerPersonNight: integer("entry_price_per_person_night"),
  // Snapshot of the tent price per night at booking time; null = to be confirmed.
  tentPricePerNight: integer("tent_price_per_night"),
  // Combos asked for (migration 0042): a copy of each one when the request was sent.
  combos: jsonb("combos").$type<ReservationComboLine[]>().notNull().default([]),
  // Tents inside those combos. claim_camping_nights holds tent_count + combo_tent_count
  // on every night, so a combo can never take a tent another booking already has.
  comboTentCount: integer("combo_tent_count").notNull().default(0),
  estimatedTotal: integer("estimated_total"),
  locale: text("locale").notNull().default("es"),
  occupancyAllocatedAt: timestamp("occupancy_allocated_at"),
  calendarEventId: text("calendar_event_id"),
  calendarSyncStatus: text("calendar_sync_status").notNull().default("skipped"),
  calendarSyncAttempts: integer("calendar_sync_attempts").notNull().default(0),
  calendarSyncError: text("calendar_sync_error"),
  calendarSyncedAt: timestamp("calendar_synced_at"),
}, (table) => [
  index("reservation_status_idx").on(table.status),
  index("reservation_type_status_arrival_idx").on(table.type, table.status, table.arrivalDate),
  index("reservation_contact_id_idx").on(table.contactId),
  index("reservation_created_at_idx").on(table.createdAt),
  // The "one pending request per contact" rule looks them up.
  index("reservation_contact_email_idx").on(table.contactEmail),
  index("reservation_contact_phone_idx").on(table.contactPhone),
  appUserAccess(),
]).enableRLS()

/** Occupied people and rented tents per camping night (departure day is never a night). */
export const campingNightOccupancy = pgTable("camping_night_occupancy", {
  date: text("date").primaryKey(),
  bookedPeople: integer("booked_people").notNull().default(0),
  // Tents held by pending/confirmed bookings that night (migration 0038). The limit is the
  // number of tents in the inventory that are not in maintenance.
  bookedTents: integer("booked_tents").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  check("camping_night_occupancy_nonnegative", sql`${table.bookedPeople} >= 0`),
  check("camping_night_occupancy_tents_nonnegative", sql`${table.bookedTents} >= 0`),
  appUserAccess(),
]).enableRLS()

/** Parts of the combos (not tents: those count in booked_tents) held per night and model by
 *  pending/confirmed bookings (migration 0055). The limit is never stored: it is the number of
 *  items of that model in the inventory that are not in maintenance, read when the booking is made,
 *  so adding an item raises it by itself. model_key is "category::name" in lower case. */
export const campingNightEquipment = pgTable("camping_night_equipment", {
  date: text("date").notNull(),
  modelKey: text("model_key").notNull(),
  bookedUnits: integer("booked_units").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.date, table.modelKey] }),
  check("camping_night_equipment_nonnegative", sql`${table.bookedUnits} >= 0`),
  appUserAccess(),
]).enableRLS()

export const reservationStatusHistory = pgTable("reservation_status_history", {
  id: text("id").primaryKey(),
  reservationId: text("reservation_id").notNull().references(() => reservation.id),
  actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
  previousStatus: text("previous_status").notNull(),
  nextStatus: text("next_status").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("reservation_status_history_reservation_idx").on(table.reservationId),
  appUserAccess(),
]).enableRLS()

/** Durable work items; Resend accepts stable idempotency keys per notification. */
export const reservationNotification = pgTable("reservation_notification", {
  id: text("id").primaryKey(),
  reservationId: text("reservation_id").notNull().references(() => reservation.id),
  kind: text("kind").notNull(),
  status: text("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  lastError: text("last_error"),
  sentAt: timestamp("sent_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("reservation_notification_status_idx").on(table.status),
  index("reservation_notification_reservation_idx").on(table.reservationId),
  appUserAccess(),
]).enableRLS()

/** Camping experience posts submitted from the camping page. */
export const campingPost = pgTable("camping_post", {
  id: text("id").primaryKey(),
  authorName: text("author_name").notNull(),
  visitDate: text("visit_date").notNull(),
  comment: text("comment").notNull(),
  contactInfo: text("contact_info").notNull(),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
  rating: integer("rating").notNull(),
  // "incident" | "review" | "tip" | "question" (legacy rows may still say "suggestion",
  // normalized to "review" by lib/posts/shared.ts::normalizePostCategory)
  category: text("category").notNull().default("review"),
  // Only set when category = "incident": "low" | "medium" | "high" | "critical"
  urgencyLevel: text("urgency_level"),
  status: text("status").notNull().default("pending"),
  socialMediaUrl: text("social_media_url"),
  mediaUrls: text("media_urls").array(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("camping_post_status_idx").on(table.status),
  index("camping_post_contact_id_idx").on(table.contactId),
  appUserAccess(),
]).enableRLS()

/** Boulder ascent posts submitted from the boulder page (or from the
 *  aggregated /boulder form, which can tag zero or several problems at once). */
export const boulderPost = pgTable("boulder_post", {
  id: text("id").primaryKey(),
  authorName: text("author_name").notNull(),
  visitDate: text("visit_date").notNull(),
  // Legacy single-problem fields, kept for backward compatibility with rows
  // created before the multi-select selector (2026-09). Before that change
  // these were free-text (visitor-typed), so old rows can't reliably be
  // mapped back to a BOULDERS id â€” see system_architecture.md. New rows
  // mirror problemIds[0]'s base boulder id / problem id, or "" when the post
  // was submitted from /boulder without tagging any problem.
  boulderName: text("boulder_name").notNull(),
  routeName: text("route_name").notNull(),
  // Full set of problems the visitor tagged (0..n). Ids look like
  // "BLDR01-PP01" (boulderId-problemId). Null/empty = no problem tagged.
  problemIds: text("problem_ids").array(),
  comment: text("comment").notNull(),
  contactInfo: text("contact_info").notNull(),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
  rating: integer("rating").notNull(),
  // "incident" | "review" | "tip" | "question" (legacy rows may still say "suggestion",
  // normalized to "review" by lib/posts/shared.ts::normalizePostCategory)
  category: text("category").notNull().default("review"),
  // Only set when category = "incident": "low" | "medium" | "high" | "critical"
  urgencyLevel: text("urgency_level"),
  status: text("status").notNull().default("pending"),
  socialMediaUrl: text("social_media_url"),
  mediaUrls: text("media_urls").array(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("boulder_post_boulder_name_idx").on(table.boulderName),
  index("boulder_post_status_idx").on(table.status),
  index("boulder_post_contact_id_idx").on(table.contactId),
  appUserAccess(),
]).enableRLS()

/** Replies to any post type (muro, camping, boulder, equipos). No star rating. */
export const postReply = pgTable("post_reply", {
  id: text("id").primaryKey(),
  postType: text("post_type").notNull(), // "muro" | "camping" | "boulder" | "equipos"
  postId: text("post_id").notNull(),
  authorName: text("author_name").notNull(),
  comment: text("comment").notNull(),
  contactInfo: text("contact_info").notNull(),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("post_reply_post_type_post_id_idx").on(table.postType, table.postId),
  index("post_reply_status_idx").on(table.status),
  index("post_reply_contact_id_idx").on(table.contactId),
  appUserAccess(),
]).enableRLS()

/** Comments/reviews about the equipment rental section as a whole (not tied to
 *  a single catalog item). Simplified compared to climbPost/campingPost/
 *  boulderPost: no visit date, category, urgency or media â€” just a name,
 *  star rating and comment, same as a plain review. */
export const equipmentPost = pgTable("equipment_post", {
  id: text("id").primaryKey(),
  authorName: text("author_name").notNull(),
  comment: text("comment").notNull(),
  contactInfo: text("contact_info").notNull(),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
  rating: integer("rating").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("equipment_post_contact_id_idx").on(table.contactId),
  appUserAccess(),
]).enableRLS()

/** A single physical piece of rentable equipment (new item-level inventory,
 *  added 2026-11 as the replacement for the legacy catalog model below).
 *  Each row is one real object â€” e.g. one helmet, one pair of shoes â€” with its
 *  own sequential code ("001", "002", â€¦), category and current status. */
export const equipmentItem = pgTable("equipment_item", {
  id: text("id").primaryKey(),
  // Raw integer sequence. The user-facing code is derived as
  // String(seq).padStart(3, "0") â†’ "001", "002", â€¦ (never edited manually).
  seq: integer("seq").notNull().unique(),
  name: text("name").notNull(),
  // Id of a category: a default one (lib/equipos/categories.ts) or a row of equipment_category.
  category: text("category").notNull().default("otros"),
  // Only used in categories with sizes (climbing shoes, boots...); null otherwise.
  talla: text("talla"),
  // Rental price per day in COP; nullable = price not defined yet.
  price: integer("price"),
  imageUrl: text("image_url"),
  // Free notes to keep in mind about the item (e.g. a tent's measurements for the
  // mattress). Only shown in the admin/staff panel; null = no notes.
  details: text("details"),
  // "disponible" | "rentado" | "mantenimiento" â€” kept in sync by the rental actions.
  status: text("status").notNull().default("disponible"),
  // Set when an item with rental history is deleted: it leaves the inventory and
  // the public site, but its rentals keep existing. null = in the inventory.
  deletedAt: timestamp("deleted_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("equipment_item_status_idx").on(table.status),
  index("equipment_item_category_idx").on(table.category),
  appUserAccess(),
]).enableRLS()

/**
 * Equipment categories edited from the panel. The default ones live in
 * lib/equipos/categories.ts and only have a row here (same id) after being edited; the
 * other rows are the categories added by the team. Items and combos store the id, so a
 * new name shows everywhere. See system_architecture.md section 6.b.4.
 */
export const equipmentCategory = pgTable("equipment_category", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // English name; "" = the Spanish one is shown.
  nameEn: text("name_en").notNull().default(""),
  // Its items have a size ("talla").
  hasSizes: boolean("has_sizes").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, () => [
  appUserAccess(),
]).enableRLS()

/** A rental movement of a single physical equipment item. */
export const equipmentItemRental = pgTable("equipment_item_rental", {
  id: text("id").primaryKey(),
  itemId: text("item_id")
    .notNull()
    .references(() => equipmentItem.id, { onDelete: "cascade" }),
  // ISO date (YYYY-MM-DD), same format as reservation.rentedAt.
  rentedAt: text("rented_at").notNull(),
  // null = still active; set when the item is returned.
  returnedAt: timestamp("returned_at"),
  // Daily price (COP) when the item was rented, so later price changes do not
  // rewrite past revenue. null = the item had no price yet. In a combo it is the part
  // of the combo price assigned to this item.
  price: integer("price"),
  // The item's own price that day, only for rentals inside a combo: the difference
  // with `price` is the discount the combo gave. null = rented alone or no price.
  listPrice: integer("list_price"),
  // null = rented alone; otherwise the combo rental it belongs to (migration 0042).
  comboRentalId: text("combo_rental_id").references(() => equipmentComboRental.id, { onDelete: "cascade" }),
  registeredByUserId: text("registered_by_user_id").references(() => user.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("equipment_item_rental_item_id_idx").on(table.itemId),
  index("equipment_item_rental_combo_rental_id_idx").on(table.comboRentalId),
  appUserAccess(),
]).enableRLS()

/**
 * A combo (added 2026-12): two or more models of the inventory rented together for
 * a lower price. Not a physical item: renting it rents one physical item per unit of
 * each part. See lib/equipos/combos.ts and system_architecture.md section 6.b.3.
 */
export const equipmentCombo = pgTable("equipment_combo", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // Price of the whole combo per day (COP). Always equal to the sum of its parts.
  price: integer("price").notNull(),
  imageUrl: text("image_url"),
  details: text("details"),
  // false = kept, but cannot be rented from the panel nor asked for in a booking.
  active: boolean("active").notNull().default(true),
  // Offered in the camping booking form (only while it is also active).
  showInReservations: boolean("show_in_reservations").notNull().default(false),
  // A combo with rentals is hidden instead of erased, like the items.
  deletedAt: timestamp("deleted_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  check("equipment_combo_price_nonnegative", sql`${table.price} >= 0`),
  appUserAccess(),
]).enableRLS()

/** One line of a combo: a model (category + item name), how many units, and the part
 *  of the combo price that goes to each unit. */
export const equipmentComboPart = pgTable("equipment_combo_part", {
  id: text("id").primaryKey(),
  comboId: text("combo_id")
    .notNull()
    .references(() => equipmentCombo.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  category: text("category").notNull(),
  // The item name as written in the inventory, e.g. "Simond MT500".
  modelName: text("model_name").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPrice: integer("unit_price").notNull(),
}, (table) => [
  index("equipment_combo_part_combo_id_idx").on(table.comboId),
  check("equipment_combo_part_quantity_positive", sql`${table.quantity} >= 1`),
  check("equipment_combo_part_unit_price_nonnegative", sql`${table.unitPrice} >= 0`),
  appUserAccess(),
]).enableRLS()

/** One rental of a combo. Its items are the `equipment_item_rental` rows that point
 *  here; name and price are copies of that day. */
export const equipmentComboRental = pgTable("equipment_combo_rental", {
  id: text("id").primaryKey(),
  comboId: text("combo_id").references(() => equipmentCombo.id, { onDelete: "set null" }),
  comboName: text("combo_name").notNull(),
  // What was charged for the whole combo (sum of its item rentals).
  price: integer("price").notNull(),
  // ISO date (YYYY-MM-DD), same as its item rentals.
  rentedAt: text("rented_at").notNull(),
  registeredByUserId: text("registered_by_user_id").references(() => user.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("equipment_combo_rental_combo_id_idx").on(table.comboId),
  appUserAccess(),
]).enableRLS()

/** One group of visitors that arrived at the park ("Ingresos"), registered by
 *  admin or staff. Climbing: one day, per person. Camping: per person per night,
 *  climbing included; `climbers` says how many also climbed. See lib/ingresos. */
export const visitorEntry = pgTable("visitor_entry", {
  id: text("id").primaryKey(),
  // "escalada" | "boulder" | "camping" (app-level validation, lib/ingresos/types.ts).
  activity: text("activity").notNull(),
  people: integer("people").notNull(),
  // How many of the group climbed; equal to `people` for "escalada" and "boulder".
  climbers: integer("climbers").notNull(),
  // ISO date (YYYY-MM-DD) and "HH:MM" (Colombia time) of arrival; "" = unknown time (imported).
  entryDate: text("entry_date").notNull(),
  entryTime: text("entry_time").notNull(),
  // ISO date; only for camping. Nights = departure - entry (0 for climbing).
  departureDate: text("departure_date"),
  nights: integer("nights").notNull().default(0),
  // Tariff in force when registered (COP per person per day or per night), so
  // later price changes do not rewrite the history.
  unitPrice: integer("unit_price").notNull(),
  expectedTotal: integer("expected_total").notNull(),
  amountPaid: integer("amount_paid").notNull(),
  notes: text("notes").notNull().default(""),
  registeredByUserId: text("registered_by_user_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("visitor_entry_entry_date_idx").on(table.entryDate),
  check("visitor_entry_people_check", sql`${table.people} > 0 AND ${table.climbers} BETWEEN 0 AND ${table.people}`),
  appUserAccess(),
]).enableRLS()

/** Maintenance log ("BitÃ¡cora") of the climbing wall: one entry per change made
 *  to the bolts (chapas) of a route. Admin-only; see lib/muro/bitacora. */
export const wallMaintenanceLog = pgTable("wall_maintenance_log", {
  id: text("id").primaryKey(),
  // Base id of MURO_ROUTES (e.g. "MBS02"). Logical reference, no FK (routes live in code).
  routeId: text("route_id").notNull(),
  // Bolt (chapa) numbers within the route affected by this change; visible id = "MBS02-C05".
  boltNumbers: integer("bolt_numbers").array().notNull(),
  // ISO date (YYYY-MM-DD), same format as equipmentItemRental.rentedAt.
  changeDate: text("change_date").notNull(),
  // "acero_inoxidable" | "acero_galvanizado" | null (optional, app-level validation only).
  anchorType: text("anchor_type"),
  notes: text("notes").notNull().default(""),
  createdByUserId: text("created_by_user_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("wall_maintenance_log_route_id_idx").on(table.routeId),
  index("wall_maintenance_log_change_date_idx").on(table.changeDate),
  appUserAccess(),
]).enableRLS()

/** A professional guide or agency shown in the "GuÃ­as Profesionales" section
 *  of /escalada. Managed from the admin/staff panel; ordered by `position`. */
export const guide = pgTable("guide", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  logoUrl: text("logo_url"),
  // WhatsApp number (digits, optional leading "+"). Shown as a WhatsApp button.
  phone: text("phone").notNull().default(""),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("guide_position_idx").on(table.position),
  appUserAccess(),
]).enableRLS()

/** One extra/contact link per guide (Instagram, website, Facebook, â€¦).
 *  A guide can have several links, ordered by `position`. */
export const guideLink = pgTable("guide_link", {
  id: text("id").primaryKey(),
  guideId: text("guide_id")
    .notNull()
    .references(() => guide.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  url: text("url").notNull(),
  icon: text("icon").notNull().default("web"),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("guide_link_guide_id_idx").on(table.guideId),
  appUserAccess(),
]).enableRLS()

/** Community matchmaking post: a visitor announces a future plan (climbing,
 *  bouldering, hiking, camping...) so others can find them and coordinate.
 *  Unlike climbPost/campingPost/boulderPost (reviews of a past visit), this is
 *  a single unified table across activities (see system_architecture.md) â€”
 *  the plan is always in the future, not a review of something already done.
 *  Replies use the existing `postReply` table with postType = "comunidad". */
export const communityPost = pgTable("community_post", {
  id: text("id").primaryKey(),
  authorName: text("author_name").notNull(),
  // Shown publicly (unlike other post families) so other visitors can
  // coordinate directly â€” see system_architecture.md for the privacy trade-off.
  // Hidden once the plan is cancelled or its date has passed, and blanked ("") by the
  // hourly cron 30 days after that date (lib/comunidad/cleanup.ts).
  contactInfo: text("contact_info").notNull(),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
  publicContactConsentAt: timestamp("public_contact_consent_at"),
  // "escalada_deportiva" | "boulder" | "senderismo" | "camping" | "otro"
  activity: text("activity").notNull(),
  // ISO date (YYYY-MM-DD), required: the day this plan happens. The post is
  // treated as "expired" (display-only, never stored) the day after this date.
  eventDate: text("event_date").notNull(),
  locationText: text("location_text").notNull().default(""),
  // "principiante" | "intermedio" | "avanzado" | "cualquiera"
  level: text("level"),
  // Free-text grade range (e.g. "5.10-5.12", "V3-V5") â€” scales differ per discipline.
  gradeDetail: text("grade_detail"),
  // Dynamic per-activity logistics indicators (see lib/comunidad/shared.ts
  // ACTIVITY_LOGISTICS_TAGS), e.g. "tengo_cuerda", "busco_transporte".
  logisticsTags: text("logistics_tags").array(),
  maxParticipants: integer("max_participants"),
  notes: text("notes"),
  status: text("status").notNull().default("pending"), // moderation: "pending" | "approved" | "hidden"
  // "open" | "cancelled" â€” manually set; "expired" is derived from eventDate,
  // never stored (see lib/comunidad/shared.ts::getCommunityDisplayStatus).
  eventStatus: text("event_status").notNull().default("open"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("community_post_contact_id_idx").on(table.contactId),
  appUserAccess(),
]).enableRLS()

/** Photos and videos of deleted accounts that are still in Cloudinary. The cron
 *  removes them (lib/media/cloudinary-delete.ts) and then the row. */
export const mediaDeletion = pgTable("media_deletion", {
  url: text("url").primaryKey(),
  attempts: integer("attempts").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

/** Public form/chat/login counters (lib/rate-limit). `key` is a hash: no IP,
 *  email or phone is stored. Rows are deleted after their window ends. */
export const rateLimit = pgTable("rate_limit", {
  key: text("key").primaryKey(),
  hits: integer("hits").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("rate_limit_reset_at_idx").on(table.resetAt),
  appUserAccess(),
]).enableRLS()

/** Unexpected errors (lib/monitoring), already without private data. One row per
 *  kind of error: `hits` counts how many times it happened. */
export const errorEvent = pgTable("error_event", {
  fingerprint: text("fingerprint").primaryKey(),
  source: text("source").notNull(), // "server" | "request" | "client"
  scope: text("scope").notNull(),
  message: text("message").notNull(),
  stack: text("stack"),
  path: text("path"),
  hits: integer("hits").notNull().default(1),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  notifiedAt: timestamp("notified_at", { withTimezone: true }),
}, (table) => [
  index("error_event_last_seen_at_idx").on(table.lastSeenAt),
  appUserAccess(),
]).enableRLS()

/**
 * Beta weather pages (migration 0056, section 44): the last forecast (key "forecast") and the
 * AI texts everybody shares, each one made from the forecast named in `version`. Nothing here
 * is personal. `locked_until` lets only one visit at a time ask MET Norway.
 */
export const weatherCache = pgTable("weather_cache", {
  key: text("key").primaryKey(),
  data: jsonb("data"),
  version: text("version"),
  lastModified: text("last_modified"),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
}, (table) => [
  index("weather_cache_expires_at_idx").on(table.expiresAt),
  appUserAccess(),
]).enableRLS()

/** One row per night: what the forecast said that day and what the team saw the next morning. */
export const weatherNight = pgTable("weather_night", {
  date: text("date").primaryKey(), // ISO date where the night starts
  forecast: jsonb("forecast").$type<SavedNight>(),
  observed: text("observed").array(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

/**
 * Beta ideas of the panel (section 45). Libreta de escalada: the lines of the wall a person marked
 * as done or as a project. `route_id` is a line, "MBS07" or "MBS14-5.9" (getMuroRouteOptions).
 */
export const betaClimbLog = pgTable("beta_climb_log", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  routeId: text("route_id").notNull(),
  status: text("status").notNull(), // "done" | "project"
  doneOn: text("done_on"), // ISO date, only when status is "done"
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.routeId] }),
  appUserAccess(),
]).enableRLS()

/** Beta sobre la línea: a tip placed on a point of a route. `position` goes from 0 (foot) to 100 (anchor). */
export const betaRouteTip = pgTable("beta_route_tip", {
  id: text("id").primaryKey(),
  routeId: text("route_id").notNull(), // the route, "MBS07" (never the sub-level)
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // "tip" | "safety"
  position: integer("position").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("beta_route_tip_route_id_idx").on(table.routeId),
  appUserAccess(),
]).enableRLS()

/**
 * ¿Quién va?: someone asks to join a plan of Comunidad. The contact of the plan is shown to that
 * person only when the request is "accepted". Until plans have an owner account, the team answers.
 */
export const communityJoin = pgTable("community_join", {
  postId: text("post_id").notNull().references(() => communityPost.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"), // "pending" | "accepted" | "declined"
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
}, (table) => [
  primaryKey({ columns: [table.postId, table.userId] }),
  appUserAccess(),
]).enableRLS()

/**
 * Bono de regalo: a day of climbing or camping nights paid in advance. `amount` is fixed when the
 * voucher is made. The team confirms the payment ("paid") and later marks it used ("redeemed").
 */
export const giftVoucher = pgTable("gift_voucher", {
  code: text("code").primaryKey(),
  kind: text("kind").notNull(), // "climb_day" | "camping_night"
  people: integer("people").notNull(),
  nights: integer("nights").notNull(),
  amount: integer("amount").notNull(), // COP
  recipientName: text("recipient_name").notNull(),
  message: text("message").notNull().default(""),
  status: text("status").notNull().default("pending"), // "pending" | "paid" | "redeemed" | "cancelled"
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
}, (table) => [
  index("gift_voucher_status_idx").on(table.status),
  appUserAccess(),
]).enableRLS()

/**
 * Pase de llegada (Beta, section 45): the trip, an emergency contact and the acceptance of the
 * terms, made before arriving. At the entrance the team checks it in and a `visitor_entry` is
 * created from it. The emergency contact is personal data: only the owner and the team see it.
 */
export const arrivalPass = pgTable("arrival_pass", {
  code: text("code").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  activity: text("activity").notNull(), // "escalada" | "boulder" | "camping"
  people: integer("people").notNull(),
  climbers: integer("climbers").notNull(),
  nights: integer("nights").notNull(),
  arrivalDate: text("arrival_date").notNull(), // ISO date
  emergencyName: text("emergency_name").notNull(),
  emergencyPhone: text("emergency_phone").notNull(),
  rulesAcceptedAt: timestamp("rules_accepted_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("issued"), // "issued" | "used" | "cancelled"
  entryId: text("entry_id").references(() => visitorEntry.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  usedAt: timestamp("used_at", { withTimezone: true }),
}, (table) => [
  index("arrival_pass_user_id_idx").on(table.userId),
  index("arrival_pass_arrival_date_idx").on(table.arrivalDate),
  appUserAccess(),
]).enableRLS()

/** A number or a short text the Beta pages keep (section 45.10). Today only "parking_capacity". */
export const betaSetting = pgTable("beta_setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

/** Cupos de carro (logística): a vehicle the team expects in the parking lot on one day. */
export const betaParkingVehicle = pgTable("beta_parking_vehicle", {
  id: text("id").primaryKey(),
  date: text("date").notNull(), // ISO date
  kind: text("kind").notNull(), // "car" | "motorcycle"
  label: text("label").notNull(), // who it is for: a group or a name; never a plate
  notes: text("notes").notNull().default(""),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("beta_parking_vehicle_date_idx").on(table.date),
  appUserAccess(),
]).enableRLS()

/** Mingas del lugar: a work day of volunteers. */
export const betaMinga = pgTable("beta_minga", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  notes: text("notes").notNull().default(""),
  mingaDate: text("minga_date").notNull(), // ISO date
  startTime: text("start_time").notNull(), // "HH:MM"
  hours: integer("hours").notNull(),
  capacity: integer("capacity").notNull(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("beta_minga_date_idx").on(table.mingaDate),
  appUserAccess(),
]).enableRLS()

/** Someone signed up to a minga. `attended` is marked by the team afterwards and is what counts as hours. */
export const betaMingaJoin = pgTable("beta_minga_join", {
  mingaId: text("minga_id").notNull().references(() => betaMinga.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  attended: boolean("attended").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.mingaId, table.userId] }),
  index("beta_minga_join_user_id_idx").on(table.userId),
  appUserAccess(),
]).enableRLS()

/** Cerca de aquí: a place around the park that is worth telling visitors about. */
export const betaNearbyPlace = pgTable("beta_nearby_place", {
  id: text("id").primaryKey(),
  category: text("category").notNull(), // "eat" | "shop" | "transport" | "health" | "sleep" | "other"
  name: text("name").notNull(),
  note: text("note").notNull().default(""),
  minutes: integer("minutes"), // minutes by car from the park, null = unknown
  contact: text("contact").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

/** Caminatas cortas: a walk with its route. `points` are [lat, lon, elevation] of a GPS track, at most 200. */
export const betaShortTrail = pgTable("beta_short_trail", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  difficulty: text("difficulty").notNull(), // "easy" | "medium" | "hard"
  notes: text("notes").notNull().default(""),
  points: jsonb("points").$type<number[][]>().notNull().default([]),
  distanceM: integer("distance_m").notNull(),
  gainM: integer("gain_m").notNull(),
  minutes: integer("minutes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

/** Plan familiar: what the team answers to the questions of parents. `key` is one of lib/beta/family.ts. */
export const betaFamilyAnswer = pgTable("beta_family_answer", {
  key: text("key").primaryKey(),
  answer: text("answer").notNull(),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, () => [appUserAccess()]).enableRLS()

export type ErrorEventRow = typeof errorEvent.$inferSelect
export type User = typeof user.$inferSelect
export type Contact = typeof contact.$inferSelect
export type ContactVerification = typeof contactVerification.$inferSelect
export type PrivacyConsent = typeof privacyConsent.$inferSelect
export type Session = typeof session.$inferSelect
export type SiteSettings = typeof siteSettings.$inferSelect
export type SiteAnnouncement = typeof siteAnnouncement.$inferSelect
export type ClimbPost = typeof climbPost.$inferSelect
export type CampingPost = typeof campingPost.$inferSelect
export type BoulderPost = typeof boulderPost.$inferSelect
export type PostReply = typeof postReply.$inferSelect
export type CommunityPost = typeof communityPost.$inferSelect
export type EquipmentPost = typeof equipmentPost.$inferSelect
export type ChatSession = typeof chatSession.$inferSelect
export type ChatMessage = typeof chatMessage.$inferSelect
export type Reservation = typeof reservation.$inferSelect
export type EquipmentItem = typeof equipmentItem.$inferSelect
export type EquipmentItemRental = typeof equipmentItemRental.$inferSelect
export type EquipmentCombo = typeof equipmentCombo.$inferSelect
export type EquipmentComboPart = typeof equipmentComboPart.$inferSelect
export type EquipmentComboRental = typeof equipmentComboRental.$inferSelect
export type VisitorEntry = typeof visitorEntry.$inferSelect
export type Guide = typeof guide.$inferSelect
export type GuideLink = typeof guideLink.$inferSelect
