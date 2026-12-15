import "server-only"
import { eq, inArray, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { campingNightOccupancy, siteSettings } from "@/lib/db/schema"
import { bogotaToday } from "@/lib/date"
import { findEquipmentFullNights } from "@/lib/reservas/equipment-nights"

/** Never use cached settings for a capacity decision. */
export async function getCampingCapacity(): Promise<number | null> {
  const [row] = await db
    .select({ capacity: siteSettings.campingCapacityPerNight })
    .from(siteSettings)
    .where(eq(siteSettings.id, "default"))
    .limit(1)
  return row?.capacity ?? null
}

export type NightOccupancy = {
  date: string
  booked: number
  capacity: number | null
  remaining: number | null
  /** Tents held by pending/confirmed bookings that night. */
  bookedTents: number
}

export async function getNightOccupancy(dates: string[]): Promise<NightOccupancy[]> {
  const unique = [...new Set(dates)].sort()
  if (!unique.length) return []
  const [capacity, rows] = await Promise.all([
    getCampingCapacity(),
    db.select().from(campingNightOccupancy).where(inArray(campingNightOccupancy.date, unique)),
  ])
  const byDate = new Map(rows.map((row) => [row.date, row]))
  return unique.map((date) => {
    const booked = byDate.get(date)?.bookedPeople ?? 0
    return {
      date,
      booked,
      capacity,
      remaining: capacity === null ? null : capacity - booked,
      bookedTents: byDate.get(date)?.bookedTents ?? 0,
    }
  })
}

export async function getUpcomingOccupancy(days = 14): Promise<NightOccupancy[]> {
  const today = bogotaToday()
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(Date.parse(`${today}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10))
  return getNightOccupancy(dates)
}

export async function setCampingCapacityInDb(capacity: number | null): Promise<void> {
  await db.execute(sql`select set_camping_capacity(${capacity})`)
}

/** Nights on which the equipment of these combos no longer fits, for the message after a refusal. */
export function getEquipmentFullNights(combos: unknown, nights: string[]): Promise<string[]> {
  return findEquipmentFullNights(db, combos, nights)
}
