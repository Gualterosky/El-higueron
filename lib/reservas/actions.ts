"use server"

import { randomUUID } from "crypto"
import { and, eq, gt, inArray, or, sql } from "drizzle-orm"
import { refresh } from "next/cache"
import { z } from "zod"
import { db } from "@/lib/db"
import { reservation, reservationNotification } from "@/lib/db/schema"
import { getAuthorizedSession, getModeratorSession } from "@/lib/auth/guards"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { normalizeEmail, normalizePhone } from "@/lib/contacts/normalize"
import { getCampingTentInfo } from "@/lib/equipos/item-queries"
import { getReservableCombos } from "@/lib/equipos/combo-queries"
import { MAX_COMBO_LINES, type ReservationComboLine } from "@/lib/reservas/types"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"
import { isCalendarSyncEnabled } from "@/lib/calendar/google-calendar"
import { processReservationJobs, processReservationJobsLater, sendCustomerNotice } from "@/lib/reservas/jobs"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { getCampingCapacity, getEquipmentFullNights, getNightOccupancy } from "@/lib/reservas/occupancy"
import { getBookingRules } from "@/lib/reservas/rules"
import { hasDatabaseError } from "@/lib/reservas/db-errors"
import { cancelOwnReservation } from "@/lib/reservas/release"
import {
  MAX_ADVANCE_DAYS,
  MAX_NIGHTS,
  MAX_PEOPLE,
  calcDepartureDate,
  calcReservationTotals,
  listCampingNights,
} from "@/lib/reservas/pricing"

/**
 * Server-side contract for the camping booking form.
 * Mirrors the client schema in components/reservation-form.tsx — the client copy
 * exists for instant feedback, this one is the source of truth.
 */
const reservationSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    contactEmail: z.string().trim().max(200).optional().nullable(),
    contactPhone: z.string().trim().max(50).optional().nullable(),
    numberOfPeople: z.number().int().min(1).max(MAX_PEOPLE),
    arrivalDate: isoDateSchema,
    nights: z.number().int().min(1).max(MAX_NIGHTS),
    tentCount: z.number().int().min(0).max(MAX_PEOPLE).default(0),
    // Combos shown by the form (section 6.b.3) with the price the person saw.
    combos: z
      .array(z.object({
        comboId: z.string().min(1).max(100),
        quantity: z.number().int().min(1).max(MAX_PEOPLE),
        quotedPricePerNight: z.number().int().min(0).max(100_000_000),
      }))
      .max(MAX_COMBO_LINES)
      .default([]),
    quotedCampingPricePerNight: z.number().int().min(0).max(1_000_000),
    notes: z.string().trim().max(500).optional().nullable(),
    locale: z.string().max(10).optional(),
    requestId: z.string().uuid().optional(),
    privacyConsent: z.boolean().refine(Boolean),
  })
  .superRefine((data, ctx) => {
    const email = data.contactEmail ? normalizeEmail(data.contactEmail) : null
    const phone = data.contactPhone ? normalizePhone(data.contactPhone) : null
    if (data.contactEmail && !email) ctx.addIssue({ code: "custom", path: ["contactEmail"], message: "invalid_email" })
    if (data.contactPhone && !phone) ctx.addIssue({ code: "custom", path: ["contactPhone"], message: "invalid_phone" })
    if (!data.contactEmail && !data.contactPhone) {
      ctx.addIssue({ code: "custom", path: ["contactEmail"], message: "contact_required" })
    }
    if (new Set(data.combos.map((combo) => combo.comboId)).size !== data.combos.length) {
      ctx.addIssue({ code: "custom", path: ["combos"], message: "repeated_combo" })
    }
    const minimum = calcDepartureDate(bogotaToday(), 1)
    if (minimum && data.arrivalDate < minimum) {
      ctx.addIssue({ code: "custom", path: ["arrivalDate"], message: "arrival_in_the_past" })
    }
    // Widest the panel allows; the real limit is checked with the booking rules.
    const latest = calcDepartureDate(bogotaToday(), MAX_ADVANCE_DAYS)
    if (latest && data.arrivalDate > latest) {
      ctx.addIssue({ code: "custom", path: ["arrivalDate"], message: "arrival_too_far" })
    }
  })

export type ReservationInput = {
  name: string
  contactEmail?: string
  contactPhone?: string
  numberOfPeople: number
  arrivalDate: string
  nights: number
  tentCount?: number
  combos?: { comboId: string; quantity: number; quotedPricePerNight: number }[]
  quotedCampingPricePerNight: number
  notes?: string
  locale?: string
  requestId?: string
  privacyConsent: boolean
}

export type SubmitReservationResult =
  | { ok: true; id: string; emailSent: boolean }
  | {
    ok: false
    error:
      | "validation" | "price_changed" | "unavailable" | "tents_unavailable" | "combos_unavailable" | "cancelled" | "rate_limited" | "failed"
      // A combo was turned off, changed its price or has fewer items than asked for.
      | "combos_changed"
      // This form already saved a request, with other data: the answer was lost on the way.
      | "already_submitted"
      // Web limits (section 32.4): longer stays, bigger groups and a second request go by WhatsApp.
      | "too_many_nights" | "too_many_people" | "pending_exists" | "too_far_ahead"
    fullNights?: string[]
    /** The limit that was passed, for too_many_nights, too_many_people and too_far_ahead. */
    limit?: number
  }

export async function submitReservationAction(
  input: ReservationInput,
): Promise<SubmitReservationResult> {
  const parsed = reservationSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  const data = parsed.data
  const email = data.contactEmail ? normalizeEmail(data.contactEmail) : null
  const phone = data.contactPhone ? normalizePhone(data.contactPhone) : null
  const departureDate = calcDepartureDate(data.arrivalDate, data.nights)
  if (!departureDate || (!email && !phone)) return { ok: false, error: "validation" }
  const bookingNights = listCampingNights(data.arrivalDate, data.nights)
  if (bookingNights.length !== data.nights) return { ok: false, error: "validation" }
  const comboKey = (lines: { comboId: string; quantity: number }[]) =>
    lines.map((line) => `${line.comboId}:${line.quantity}`).sort().join(",")

  async function existingSubmission(): Promise<SubmitReservationResult | null> {
    if (!data.requestId) return null
    const [saved] = await db.select().from(reservation).where(eq(reservation.id, data.requestId)).limit(1)
    if (!saved) return null
    if (saved.type !== "camping" || saved.name !== data.name ||
      saved.contactEmail !== email || saved.contactPhone !== phone ||
      saved.numberOfPeople !== data.numberOfPeople ||
      saved.arrivalDate !== data.arrivalDate || saved.departureDate !== departureDate ||
      saved.tentCount !== data.tentCount ||
      comboKey(saved.combos ?? []) !== comboKey(data.combos) ||
      saved.entryPricePerPersonNight !== data.quotedCampingPricePerNight ||
      saved.notes !== (data.notes || null)) {
      return { ok: false, error: "already_submitted" }
    }
    if (saved.status === "cancelled") return { ok: false, error: "cancelled" }
    const [notice] = await db.select({ status: reservationNotification.status })
      .from(reservationNotification)
      .where(eq(reservationNotification.id, `${saved.id}:pre_customer`)).limit(1)
    return { ok: true, id: saved.id, emailSent: notice?.status === "sent" }
  }

  try {
    const saved = await existingSubmission()
    if (saved) return saved
  } catch (error) {
    console.error("[reservas] idempotency lookup failed:", error)
    return { ok: false, error: "failed" }
  }

  // After the lookup above: retrying a booking that was already saved is not a new one.
  if (await isRateLimited("reserva", [email, phone])) return { ok: false, error: "rate_limited" }

  try {
    const [rules, capacity] = await Promise.all([getBookingRules({ db }), getCampingCapacity()])
    if (data.nights > rules.maxOnlineNights) {
      return { ok: false, error: "too_many_nights", limit: rules.maxOnlineNights }
    }
    const latestArrival = calcDepartureDate(bogotaToday(), rules.maxAdvanceDays)
    if (latestArrival && data.arrivalDate > latestArrival) {
      return { ok: false, error: "too_far_ahead", limit: rules.maxAdvanceDays }
    }
    if (capacity !== null && data.numberOfPeople > capacity) {
      return { ok: false, error: "too_many_people", limit: capacity }
    }
    // One request waiting for confirmation per email or phone: the rest go by WhatsApp.
    // This answers early; claim_camping_nights repeats it under a lock for two sent at once.
    const sameContact = [
      ...(email ? [eq(reservation.contactEmail, email)] : []),
      ...(phone ? [eq(reservation.contactPhone, phone)] : []),
    ]
    const [waiting] = await db
      .select({ id: reservation.id })
      .from(reservation)
      .where(and(
        eq(reservation.type, "camping"),
        eq(reservation.status, "pending"),
        gt(reservation.departureDate, bogotaToday()),
        or(...sameContact),
      ))
      .limit(1)
    if (waiting) return { ok: false, error: "pending_exists" }
  } catch (error) {
    console.error("[reservas] booking rules check failed:", error)
    return { ok: false, error: "failed" }
  }

  // Combos: only the ones the form may show (active + "show in reservations"), at the
  // price the person saw and no more than the inventory can give. Copied into the booking.
  let comboLines: ReservationComboLine[] = []
  if (data.combos.length > 0) {
    try {
      const reservable = await getReservableCombos()
      for (const asked of data.combos) {
        const combo = reservable.find((entry) => entry.id === asked.comboId)
        if (!combo || combo.price !== asked.quotedPricePerNight || asked.quantity > combo.maxUnits) {
          return { ok: false, error: "combos_changed" }
        }
      }
      comboLines = data.combos.map((asked) => {
        const combo = reservable.find((entry) => entry.id === asked.comboId)!
        return {
          comboId: combo.id,
          name: combo.name,
          quantity: asked.quantity,
          pricePerNight: combo.price,
          listPricePerNight: combo.listPrice,
          tentsPerUnit: combo.tentsPerUnit,
          parts: combo.parts.map((part) => ({ category: part.category, name: part.modelName, quantity: part.quantity })),
        }
      })
    } catch (error) {
      console.error("[reservas] combos lookup failed:", error)
      return { ok: false, error: "failed" }
    }
  }
  const comboTentCount = comboLines.reduce((sum, line) => sum + line.quantity * line.tentsPerUnit, 0)
  const tentsAsked = data.tentCount + comboTentCount

  const tentInfo = tentsAsked > 0 ? await getCampingTentInfo() : null
  if (data.tentCount > 0 && (!tentInfo || data.tentCount > Math.min(tentInfo.maxTents, data.numberOfPeople))) {
    return { ok: false, error: "validation" }
  }
  // Tents alone plus tents inside combos can never pass the tents in the inventory.
  if (tentsAsked > 0 && (!tentInfo || tentsAsked > tentInfo.maxTents)) {
    return { ok: false, error: "tents_unavailable" }
  }
  const tentPricePerNight = tentInfo?.pricePerNight ?? null
  const totals = calcReservationTotals({
    people: data.numberOfPeople,
    nights: data.nights,
    tents: data.tentCount,
    entryPricePerPersonNight: data.quotedCampingPricePerNight,
    tentPricePerNight,
    combos: comboLines,
  })
  if (totals.total > 2_147_483_647) return { ok: false, error: "validation" }

  try {
    const id = data.requestId ?? randomUUID()
    const [emailContactId, phoneContactId] = await Promise.all([
      email ? upsertContactFromSubmission({ raw: email, name: data.name, source: "reserva" }) : null,
      phone ? upsertContactFromSubmission({ raw: phone, name: data.name, source: "reserva" }) : null,
    ])

    await db.batch([db.insert(reservation).values({
      id,
      type: "camping",
      name: data.name,
      contactInfo: email ?? phone ?? "",
      contactId: emailContactId ?? phoneContactId,
      contactEmail: email,
      contactPhone: phone,
      numberOfPeople: data.numberOfPeople,
      arrivalDate: data.arrivalDate,
      departureDate,
      nights: data.nights,
      mayStayExtra: false,
      tentCount: data.tentCount,
      entryPricePerPersonNight: data.quotedCampingPricePerNight,
      tentPricePerNight: data.tentCount > 0 ? tentPricePerNight : null,
      combos: comboLines,
      comboTentCount,
      estimatedTotal: totals.total,
      notes: data.notes || null,
      status: "pending",
      locale: data.locale === "en" ? "en" : "es",
      calendarEventId: id.replace(/-/g, ""),
      calendarSyncStatus: isCalendarSyncEnabled() ? "pending" : "skipped",
    }), consentInsert("reserva", id),
    db.execute(sql`select claim_camping_nights(${id}, true)`),
    db.insert(reservationNotification).values({ id: `${id}:pre_admin`, reservationId: id, kind: "pre_admin" }),
    ...(email
      ? [db.insert(reservationNotification).values({ id: `${id}:pre_customer`, reservationId: id, kind: "pre_customer" })]
      : []),
    ])

    refresh()
    // External services cannot roll back a committed Neon reservation. The visitor waits only
    // for their own email; the notice to the team and the calendar go after the answer.
    let emailSent = false
    try {
      emailSent = await sendCustomerNotice(id)
    } catch (jobError) {
      console.error("[reservas] customer email failed after commit:", jobError)
    }
    processReservationJobsLater(id)
    return { ok: true, id, emailSent }
  } catch (error) {
    console.error("[reservas] submitReservationAction failed:", error)
    if (data.requestId && hasDatabaseError(error, "duplicate key")) {
      try {
        const saved = await existingSubmission()
        if (saved) return saved
      } catch (lookupError) {
        console.error("[reservas] retry lookup failed:", lookupError)
      }
    }
    if (hasDatabaseError(error, "camping_pending_exists")) {
      return { ok: false, error: "pending_exists" }
    }
    if (hasDatabaseError(error, "camping_too_far_ahead")) {
      return { ok: false, error: "too_far_ahead" }
    }
    if (hasDatabaseError(error, "camping_price_changed")) {
      return { ok: false, error: "price_changed" }
    }
    if (hasDatabaseError(error, "camping_capacity_exceeded")) {
      try {
        const nights = await getNightOccupancy(bookingNights)
        return {
          ok: false, error: "unavailable",
          fullNights: nights.filter((night) => night.remaining !== null && night.remaining < data.numberOfPeople).map((night) => night.date),
        }
      } catch {
        return { ok: false, error: "unavailable" }
      }
    }
    if (hasDatabaseError(error, "camping_tents_exceeded")) {
      try {
        const nights = await getNightOccupancy(bookingNights)
        const tents = tentInfo?.maxTents ?? 0
        return {
          ok: false, error: "tents_unavailable",
          fullNights: nights.filter((night) => tents - night.bookedTents < tentsAsked).map((night) => night.date),
        }
      } catch {
        return { ok: false, error: "tents_unavailable" }
      }
    }
    if (hasDatabaseError(error, "camping_equipment_exceeded")) {
      // The equipment of the combos (mattresses…) is held per night and model: 0055.
      try {
        return { ok: false, error: "combos_unavailable", fullNights: await getEquipmentFullNights(comboLines, bookingNights) }
      } catch {
        return { ok: false, error: "combos_unavailable" }
      }
    }
    return { ok: false, error: "failed" }
  }
}

export type ChangeReservationResult =
  | { ok: true }
  | { ok: false; error: "unauthorized" | "validation" | "invalid_transition" | "failed" }

export async function updateReservationStatusAction(
  id: string,
  target: "confirmed" | "cancelled",
  reason?: string,
): Promise<ChangeReservationResult> {
  const session = await getModeratorSession()
  if (!session) return { ok: false, error: "unauthorized" }
  if (!z.string().uuid().safeParse(id).success || !["confirmed", "cancelled"].includes(target) ||
    (reason != null && (typeof reason !== "string" || reason.length > 500))) {
    return { ok: false, error: "validation" }
  }

  try {
    const result = await db.execute(sql<{ changed: boolean }>`
      select change_camping_reservation(${id}, ${target}, ${session.user.id}, ${reason?.trim() || null}, ${randomUUID()}) as changed
    `)
    if (!result.rows[0]?.changed) return { ok: false, error: "invalid_transition" }
    refresh()
    processReservationJobsLater(id)
    return { ok: true }
  } catch (error) {
    console.error("[reservas] updateReservationStatusAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export type CancelMyReservationResult =
  | { ok: true }
  | { ok: false; error: "unauthorized" | "validation" | "not_cancellable" | "rate_limited" | "failed" }

/** From "My bookings". Who owns it is checked inside the database function. */
export async function cancelMyReservationAction(id: string): Promise<CancelMyReservationResult> {
  const session = await getAuthorizedSession(["visitante"])
  if (!session) return { ok: false, error: "unauthorized" }
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "validation" }
  if (await isRateLimited("cancelacion", [session.user.email])) return { ok: false, error: "rate_limited" }

  try {
    const done = await cancelOwnReservation({ db }, { reservationId: id, userId: session.user.id })
    if (!done) return { ok: false, error: "not_cancellable" }
    refresh()
    processReservationJobsLater(id)
    return { ok: true }
  } catch (error) {
    console.error("[reservas] cancelMyReservationAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function retryReservationJobsAction(id: string): Promise<ChangeReservationResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "validation" }
  try {
    await db.update(reservationNotification)
      .set({ status: "pending", attempts: 0, lockedUntil: null })
      .where(and(eq(reservationNotification.reservationId, id),
        inArray(reservationNotification.status, ["failed", "skipped"])))
    if (isCalendarSyncEnabled()) {
      await db.update(reservation).set({ calendarSyncStatus: "pending", calendarSyncAttempts: 0 })
        .where(and(eq(reservation.id, id), eq(reservation.calendarSyncStatus, "failed")))
    }
    await processReservationJobs(id)
    refresh()
    return { ok: true }
  } catch (error) {
    console.error("[reservas] retryReservationJobsAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
