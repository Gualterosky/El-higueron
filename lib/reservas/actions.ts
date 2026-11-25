"use server"

import { randomUUID } from "crypto"
import { z } from "zod"
import { db } from "@/lib/db"
import { reservation } from "@/lib/db/schema"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { normalizeEmail, normalizePhone } from "@/lib/contacts/normalize"
import { getCampingTentInfo } from "@/lib/equipos/item-queries"
import { sendReservationNotifications } from "@/lib/email/reservation-notifications"
import { getSiteSettings } from "@/lib/site-settings"
import { consentInsert } from "@/lib/privacy/consent"
import {
  MAX_NIGHTS,
  MAX_PEOPLE,
  calcDepartureDate,
  calcReservationTotals,
} from "@/lib/reservas/pricing"

/** ISO calendar date (YYYY-MM-DD) that the browser <input type="date"> produces. */
const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "invalid_date")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "invalid_date")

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
    if (data.arrivalDate < todayIso()) {
      ctx.addIssue({ code: "custom", path: ["arrivalDate"], message: "arrival_in_the_past" })
    }
  })

/** Yesterday in UTC as YYYY-MM-DD. Server and client may sit in different timezones,
 *  so we only reject dates that are unambiguously in the past. */
function todayIso(): string {
  const now = new Date()
  now.setUTCDate(now.getUTCDate() - 1)
  return now.toISOString().slice(0, 10)
}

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
  privacyConsent: boolean
}

export type SubmitReservationResult =
  | { ok: true; id: string; emailSent: boolean }
  | { ok: false; error: "validation" | "price_changed" | "failed" }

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

  const { prices } = await getSiteSettings()
  if (data.quotedCampingPricePerNight !== prices.camping) {
    return { ok: false, error: "price_changed" }
  }

  const tentInfo = data.tentCount > 0 ? await getCampingTentInfo() : null
  if (data.tentCount > 0 && (!tentInfo || data.tentCount > Math.min(tentInfo.maxTents, data.numberOfPeople))) {
    return { ok: false, error: "validation" }
  }
  const tentPricePerNight = tentInfo?.pricePerNight ?? null
  const totals = calcReservationTotals({
    people: data.numberOfPeople,
    nights: data.nights,
    tents: data.tentCount,
    entryPricePerPersonNight: prices.camping,
    tentPricePerNight,
  })
  if (totals.total > 2_147_483_647) return { ok: false, error: "validation" }

  try {
    const id = randomUUID()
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
      entryPricePerPersonNight: prices.camping,
      tentPricePerNight: data.tentCount > 0 ? tentPricePerNight : null,
      estimatedTotal: totals.total,
      notes: data.notes || null,
      status: "pending",
    }), consentInsert("reserva", id)])

    // Never throws; a mail failure must not revert the saved reservation.
    await sendReservationNotifications({
      locale: data.locale,
      name: data.name,
      email,
      phone,
      people: data.numberOfPeople,
      arrivalDate: data.arrivalDate,
      departureDate,
      nights: data.nights,
      tents: data.tentCount,
      entryPricePerPersonNight: prices.camping,
      tentPricePerNight: data.tentCount > 0 ? tentPricePerNight : null,
      notes: data.notes || null,
      totals,
    })
    return { ok: true, id, emailSent: Boolean(email) }
  } catch (error) {
    console.error("[reservas] submitReservationAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
