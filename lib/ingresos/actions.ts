"use server"

import { randomUUID } from "crypto"
import { revalidatePath } from "next/cache"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/lib/db"
import { visitorEntry } from "@/lib/db/schema"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { getAdminSession, getModeratorSession } from "@/lib/auth/guards"
import { getSiteSettings } from "@/lib/site-settings"
import { isTime } from "@/lib/site-settings/types"
import { calcVisitorTotal, countNights, unitPriceFor } from "@/lib/ingresos/pricing"
import { VISITOR_ACTIVITIES, VISITOR_LIMITS, type VisitorActivity } from "@/lib/ingresos/types"

/**
 * Server actions of the visitor entries ("Ingresos"). Admin and staff register
 * and edit (getModeratorSession); only the admin deletes. The total is always
 * recalculated here with the tariff of site_settings: the browser only says what
 * was paid when it differs from the tariff. See system_architecture.md 6.c.
 */

export type VisitorActionError =
  | "unauthorized"
  | "validation"
  | "future_date"
  | "departure_before_entry"
  | "too_many_nights"
  | "climbers_exceed"
  | "not_found"
  | "failed"

export type VisitorActionResult = { ok: true; id: string } | { ok: false; error: VisitorActionError }

const entrySchema = z.object({
  activity: z.enum(VISITOR_ACTIVITIES),
  people: z.number().int().min(1).max(VISITOR_LIMITS.maxPeople),
  climbers: z.number().int().min(0).max(VISITOR_LIMITS.maxPeople),
  entryDate: isoDateSchema,
  /** "" only keeps the unknown time of an imported entry (see update). */
  entryTime: z.string().refine((value) => value === "" || isTime(value)),
  departureDate: isoDateSchema.nullable().optional(),
  /** null = paid exactly what the tariff says. */
  amountPaid: z.number().int().min(0).max(VISITOR_LIMITS.maxAmount).nullable().optional(),
  notes: z.string().trim().max(VISITOR_LIMITS.maxNotes).optional(),
})

export type VisitorEntryInput = z.infer<typeof entrySchema>

type NormalizedEntry = {
  activity: VisitorActivity
  people: number
  climbers: number
  entryDate: string
  entryTime: string
  departureDate: string | null
  nights: number
  amountPaid: number | null
  notes: string
}

/** Validates and applies the rules of each activity. */
function normalize(input: VisitorEntryInput): NormalizedEntry | VisitorActionError {
  const parsed = entrySchema.safeParse(input)
  if (!parsed.success) return "validation"
  const data = parsed.data
  if (data.entryDate > bogotaToday()) return "future_date"

  const base = {
    activity: data.activity,
    people: data.people,
    entryDate: data.entryDate,
    entryTime: data.entryTime,
    amountPaid: data.amountPaid ?? null,
    notes: data.notes ?? "",
  }

  // Climbing and boulder are one day and everyone in the group climbs.
  if (data.activity !== "camping") {
    return { ...base, climbers: data.people, departureDate: null, nights: 0 }
  }

  if (!data.departureDate) return "validation"
  const nights = countNights(data.entryDate, data.departureDate)
  if (nights < 1) return "departure_before_entry"
  if (nights > VISITOR_LIMITS.maxNights) return "too_many_nights"
  if (data.climbers > data.people) return "climbers_exceed"
  return { ...base, climbers: data.climbers, departureDate: data.departureDate, nights }
}

function revalidateVisitorPages() {
  revalidatePath("/[locale]/admin/ingresos", "page")
  revalidatePath("/[locale]/staff/ingresos", "page")
}

function totals(entry: NormalizedEntry, unitPrice: number) {
  const expectedTotal = calcVisitorTotal({ ...entry, unitPrice })
  return { unitPrice, expectedTotal, amountPaid: entry.amountPaid ?? expectedTotal }
}

export async function createVisitorEntryAction(input: VisitorEntryInput): Promise<VisitorActionResult> {
  const session = await getModeratorSession()
  if (!session) return { ok: false, error: "unauthorized" }

  const entry = normalize(input)
  if (typeof entry === "string") return { ok: false, error: entry }
  if (!entry.entryTime) return { ok: false, error: "validation" }

  try {
    const { prices } = await getSiteSettings()
    const id = randomUUID()
    await db.insert(visitorEntry).values({
      id,
      activity: entry.activity,
      people: entry.people,
      climbers: entry.climbers,
      entryDate: entry.entryDate,
      entryTime: entry.entryTime,
      departureDate: entry.departureDate,
      nights: entry.nights,
      notes: entry.notes,
      ...totals(entry, unitPriceFor(entry.activity, prices)),
      registeredByUserId: session.user.id,
    })
    revalidateVisitorPages()
    return { ok: true, id }
  } catch (error) {
    console.error("[ingresos] createVisitorEntryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function updateVisitorEntryAction(
  id: string,
  input: VisitorEntryInput,
): Promise<VisitorActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  const entry = normalize(input)
  if (typeof entry === "string") return { ok: false, error: entry }

  try {
    const [current] = await db
      .select({
        activity: visitorEntry.activity,
        entryTime: visitorEntry.entryTime,
        unitPrice: visitorEntry.unitPrice,
      })
      .from(visitorEntry)
      .where(eq(visitorEntry.id, id))
    if (!current) return { ok: false, error: "not_found" }
    if (!entry.entryTime && current.entryTime) return { ok: false, error: "validation" }

    // The tariff stays the one of the day it was registered; only a change of
    // activity takes the tariff in force for the new one.
    const unitPrice =
      current.activity === entry.activity
        ? current.unitPrice
        : unitPriceFor(entry.activity, (await getSiteSettings()).prices)

    const updated = await db
      .update(visitorEntry)
      .set({
        activity: entry.activity,
        people: entry.people,
        climbers: entry.climbers,
        entryDate: entry.entryDate,
        entryTime: entry.entryTime,
        departureDate: entry.departureDate,
        nights: entry.nights,
        notes: entry.notes,
        ...totals(entry, unitPrice),
        updatedAt: new Date(),
      })
      .where(eq(visitorEntry.id, id))
      .returning({ id: visitorEntry.id })
    if (updated.length === 0) return { ok: false, error: "not_found" }

    revalidateVisitorPages()
    return { ok: true, id }
  } catch (error) {
    console.error("[ingresos] updateVisitorEntryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function deleteVisitorEntryAction(id: string): Promise<VisitorActionResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }

  try {
    const removed = await db
      .delete(visitorEntry)
      .where(eq(visitorEntry.id, id))
      .returning({ id: visitorEntry.id })
    if (removed.length === 0) return { ok: false, error: "not_found" }

    revalidateVisitorPages()
    return { ok: true, id }
  } catch (error) {
    console.error("[ingresos] deleteVisitorEntryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
