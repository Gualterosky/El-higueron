"use server"

import { randomUUID } from "crypto"
import { and, eq, inArray, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { db } from "@/lib/db"
import { reservation, reservationNotification } from "@/lib/db/schema"
import { getAuthorizedSession, getModeratorSession } from "@/lib/auth/guards"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { normalizeEmail, normalizePhone } from "@/lib/contacts/normalize"
import { getCampingTentInfo } from "@/lib/equipos/item-queries"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"
import { isCalendarSyncEnabled } from "@/lib/calendar/google-calendar"
import { processReservationJobs } from "@/lib/reservas/jobs"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { getNightOccupancy } from "@/lib/reservas/occupancy"
import { hasDatabaseError } from "@/lib/reservas/db-errors"
import { cancelOwnReservation } from "@/lib/reservas/release"
import {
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
    const minimum = calcDepartureDate(bogotaToday(), 1)
    if (minimum && data.arrivalDate < minimum) {
      ctx.addIssue({ code: "custom", path: ["arrivalDate"], message: "arrival_in_the_past" })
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
    error: "validation" | "price_changed" | "unavailable" | "tents_unavailable" | "cancelled" | "rate_limited" | "failed"
    fullNights?: string[]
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

  async function existingSubmission(): Promise<SubmitReservationResult | null> {
    if (!data.requestId) return null
    const [saved] = await db.select().from(reservation).where(eq(reservation.id, data.requestId)).limit(1)
    if (!saved) return null
    if (saved.type !== "camping" || saved.name !== data.name ||
      saved.contactEmail !== email || saved.contactPhone !== phone ||
      saved.numberOfPeople !== data.numberOfPeople ||
      saved.arrivalDate !== data.arrivalDate || saved.departureDate !== departureDate ||
      saved.tentCount !== data.tentCount ||
      saved.entryPricePerPersonNight !== data.quotedCampingPricePerNight ||
      saved.notes !== (data.notes || null)) {
      return { ok: false, error: "validation" }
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

  const tentInfo = data.tentCount > 0 ? await getCampingTentInfo() : null
  if (data.tentCount > 0 && (!tentInfo || data.tentCount > Math.min(tentInfo.maxTents, data.numberOfPeople))) {
    return { ok: false, error: "validation" }
  }
  const tentPricePerNight = tentInfo?.pricePerNight ?? null
  const totals = calcReservationTotals({
    people: data.numberOfPeople,
    nights: data.nights,
    tents: data.tentCount,
    entryPricePerPersonNight: data.quotedCampingPricePerNight,
    tentPricePerNight,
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

    revalidatePath("/", "layout")
    // External services cannot roll back a committed Neon reservation.
    let emailSent = false
    try {
      emailSent = (await processReservationJobs(id)).customerEmailSent
    } catch (jobError) {
      console.error("[reservas] notification/sync failed after commit:", jobError)
    }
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
          fullNights: nights.filter((night) => tents - night.bookedTents < data.tentCount).map((night) => night.date),
        }
      } catch {
        return { ok: false, error: "tents_unavailable" }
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
    revalidatePath("/", "layout")
    try {
      await processReservationJobs(id)
    } catch (jobError) {
      console.error("[reservas] status changed but notifications failed:", jobError)
    }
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
    revalidatePath("/", "layout")
    try {
      await processReservationJobs(id)
    } catch (jobError) {
      console.error("[reservas] cancelled by the visitor but notifications failed:", jobError)
    }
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
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[reservas] retryReservationJobsAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
