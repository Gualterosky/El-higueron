import "server-only"
import { eq, inArray, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { campingNightOccupancy, siteSettings } from "@/lib/db/schema"
import { bogotaToday, listCampingNights } from "@/lib/reservas/pricing"

export { bogotaToday, listCampingNights } from "@/lib/reservas/pricing"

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
}

export async function getNightOccupancy(dates: string[]): Promise<NightOccupancy[]> {
  const unique = [...new Set(dates)].sort()
  if (!unique.length) return []
  const [capacity, rows] = await Promise.all([
    getCampingCapacity(),
    db.select().from(campingNightOccupancy).where(inArray(campingNightOccupancy.date, unique)),
  ])
  const counts = new Map(rows.map((row) => [row.date, row.bookedPeople]))
  return unique.map((date) => ({
    date,
    booked: counts.get(date) ?? 0,
    capacity,
    remaining: capacity === null ? null : capacity - (counts.get(date) ?? 0),
  }))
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
