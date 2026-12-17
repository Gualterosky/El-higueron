"use server"

import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { db } from "@/lib/db"
import { betaParkingVehicle, betaSetting } from "@/lib/db/schema"
import { guarded, invalid, type BetaIdeaResult } from "./guard"
import { MAX_LABEL_LENGTH, MAX_NOTE_LENGTH, MAX_PARKING_CAPACITY, PARKING_KINDS, PARKING_SETTING_KEY, addDaysIso } from "./logistics"

/** Actions of Cupos de carro (system_architecture.md, section 45.10). Administrators only. */

const vehicleSchema = z.object({
  date: isoDateSchema,
  kind: z.enum(PARKING_KINDS),
  label: z.string().trim().min(1).max(MAX_LABEL_LENGTH),
  notes: z.string().trim().max(MAX_NOTE_LENGTH).default(""),
})

/** The team writes down a vehicle that is coming. Going over the capacity is allowed: the board shows it. */
export async function addVehicleAction(input: z.input<typeof vehicleSchema>): Promise<BetaIdeaResult> {
  const parsed = vehicleSchema.safeParse(input)
  if (!parsed.success) return invalid
  const today = bogotaToday()
  if (parsed.data.date < today || parsed.data.date > addDaysIso(today, 365)) return invalid
  return guarded(async (userId) => {
    await db.insert(betaParkingVehicle).values({ id: randomUUID(), ...parsed.data, createdBy: userId })
    return { ok: true }
  })
}

export async function removeVehicleAction(id: string): Promise<BetaIdeaResult> {
  if (typeof id !== "string" || id.length === 0 || id.length > 64) return invalid
  return guarded(async () => {
    const removed = await db.delete(betaParkingVehicle).where(eq(betaParkingVehicle.id, id)).returning({ id: betaParkingVehicle.id })
    return removed.length > 0 ? { ok: true } : { ok: false, error: "not_found" }
  })
}

const capacitySchema = z.number().int().min(0).max(MAX_PARKING_CAPACITY)

export async function setParkingCapacityAction(capacity: number): Promise<BetaIdeaResult> {
  const parsed = capacitySchema.safeParse(capacity)
  if (!parsed.success) return invalid
  return guarded(async () => {
    const row = { value: String(parsed.data), updatedAt: new Date() }
    await db.insert(betaSetting).values({ key: PARKING_SETTING_KEY, ...row }).onConflictDoUpdate({ target: betaSetting.key, set: row })
    return { ok: true }
  })
}
