"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { getAdminSession } from "@/lib/auth/guards"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { db } from "@/lib/db"
import { arrivalPass, visitorEntry } from "@/lib/db/schema"
import { formatTime } from "@/lib/format-date"
import { addNights, calcVisitorTotal, unitPriceFor } from "@/lib/ingresos/pricing"
import { VISITOR_ACTIVITIES, VISITOR_LIMITS } from "@/lib/ingresos/types"
import { getSiteSettings } from "@/lib/site-settings"
import { guarded, invalid, type BetaIdeaResult } from "./guard"
import { getPassByCode } from "./queries"
import { MAX_NAME_LENGTH, MAX_PASS_DAYS_AHEAD, generatePassCode, normalizePassCode, normalizePhone, normalizeTrip, type GatePass } from "./pass"

/**
 * Actions of the Pase de llegada (system_architecture.md, section 45). Beta: only administrators
 * make passes and check them in. The emergency contact is read only by `lookupPassAction`.
 */

const DAY_MS = 86_400_000

const passSchema = z.object({
  activity: z.enum(VISITOR_ACTIVITIES),
  people: z.number().int().min(1),
  climbers: z.number().int().min(0),
  nights: z.number().int().min(0),
  arrivalDate: isoDateSchema,
  emergencyName: z.string().trim().min(2).max(MAX_NAME_LENGTH),
  emergencyPhone: z.string().trim().min(7).max(30),
  /** The terms were read and accepted: without it no pass is made. */
  rulesAccepted: z.literal(true),
})

export async function createPassAction(input: z.input<typeof passSchema>): Promise<BetaIdeaResult<{ code: string }>> {
  const parsed = passSchema.safeParse(input)
  if (!parsed.success) return invalid
  const phone = normalizePhone(parsed.data.emergencyPhone)
  const today = bogotaToday()
  const last = new Date(Date.parse(`${today}T00:00:00Z`) + MAX_PASS_DAYS_AHEAD * DAY_MS).toISOString().slice(0, 10)
  if (!phone || parsed.data.arrivalDate < today || parsed.data.arrivalDate > last) return invalid
  const trip = normalizeTrip(parsed.data)

  return guarded<{ code: string }>(async (userId) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generatePassCode()
      const created = await db
        .insert(arrivalPass)
        .values({
          code,
          userId,
          ...trip,
          arrivalDate: parsed.data.arrivalDate,
          emergencyName: parsed.data.emergencyName,
          emergencyPhone: phone,
          rulesAcceptedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ code: arrivalPass.code })
      if (created.length > 0) return { ok: true, code }
    }
    return { ok: false, error: "failed" }
  })
}

/** The owner gives up a pass that was not used. */
export async function cancelPassAction(rawCode: string): Promise<BetaIdeaResult> {
  const code = normalizePassCode(String(rawCode))
  if (!code) return invalid
  return guarded(async (userId) => {
    const changed = await db
      .update(arrivalPass)
      .set({ status: "cancelled" })
      .where(and(eq(arrivalPass.code, code), eq(arrivalPass.userId, userId), eq(arrivalPass.status, "issued")))
      .returning({ code: arrivalPass.code })
    return changed.length > 0 ? { ok: true } : { ok: false, error: "conflict" }
  })
}

/** At the entrance: what the code says. Returns the emergency contact, so only for the team. */
export async function lookupPassAction(rawCode: string): Promise<BetaIdeaResult<{ pass: GatePass }>> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  const code = normalizePassCode(String(rawCode))
  if (!code) return invalid
  try {
    const pass = await getPassByCode(code)
    return pass ? { ok: true, pass } : { ok: false, error: "not_found" }
  } catch (error) {
    console.error("[beta-ideas]", error)
    return { ok: false, error: "failed" }
  }
}

const checkInSchema = z.object({
  code: z.string().min(1).max(40),
  /** null = the group paid what the tariff says. */
  amountPaid: z.number().int().min(0).max(VISITOR_LIMITS.maxAmount).nullable(),
})

/**
 * Checks a pass in: the visit is registered in "Ingresos" with today's date and time and the
 * tariff of the moment. The pass is claimed first (`UPDATE … WHERE status = 'issued'`), so two
 * people scanning the same code cannot register the group twice.
 */
export async function checkInPassAction(input: z.input<typeof checkInSchema>): Promise<BetaIdeaResult<{ entryId: string }>> {
  const parsed = checkInSchema.safeParse(input)
  const code = parsed.success ? normalizePassCode(parsed.data.code) : null
  if (!parsed.success || !code) return invalid

  return guarded<{ entryId: string }>(async (userId) => {
    const claimed = await db
      .update(arrivalPass)
      .set({ status: "used", usedAt: new Date() })
      .where(and(eq(arrivalPass.code, code), eq(arrivalPass.status, "issued")))
      .returning({ activity: arrivalPass.activity, people: arrivalPass.people, climbers: arrivalPass.climbers, nights: arrivalPass.nights })
    const pass = claimed[0]
    if (!pass) return { ok: false, error: "conflict" }

    try {
      const trip = normalizeTrip({ activity: pass.activity as (typeof VISITOR_ACTIVITIES)[number], people: pass.people, climbers: pass.climbers, nights: pass.nights })
      const { prices } = await getSiteSettings()
      const unitPrice = unitPriceFor(trip.activity, prices)
      const expectedTotal = calcVisitorTotal({ ...trip, unitPrice })
      const entryDate = bogotaToday()
      const entryId = randomUUID()
      await db.insert(visitorEntry).values({
        id: entryId,
        activity: trip.activity,
        people: trip.people,
        climbers: trip.climbers,
        entryDate,
        entryTime: formatTime(new Date()),
        departureDate: trip.activity === "camping" ? addNights(entryDate, trip.nights) : null,
        nights: trip.nights,
        unitPrice,
        expectedTotal,
        amountPaid: parsed.data.amountPaid ?? expectedTotal,
        notes: `Pase ${code}`,
        registeredByUserId: userId,
      })
      await db.update(arrivalPass).set({ entryId }).where(eq(arrivalPass.code, code))
      revalidatePath("/[locale]/admin/ingresos", "page")
      revalidatePath("/[locale]/staff/ingresos", "page")
      return { ok: true, entryId }
    } catch (error) {
      // The visit was not registered: the pass goes back to waiting so it can be tried again.
      await db.update(arrivalPass).set({ status: "issued", usedAt: null }).where(eq(arrivalPass.code, code))
      throw error
    }
  })
}
