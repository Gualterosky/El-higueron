import { VISITOR_ACTIVITIES, type VisitorActivity } from "@/lib/ingresos/types"
import { calcVisitorTotal, unitPriceFor } from "@/lib/ingresos/pricing"
import { MAX_NIGHTS, MAX_PEOPLE } from "@/lib/reservas/pricing"
import { generateCode, normalizeCodeWith } from "./codes"

/**
 * Pase de llegada (Beta, system_architecture.md section 45). A visitor fills in the trip, an
 * emergency contact and accepts the terms before arriving; at the entrance the team scans or types
 * the code and the visit is registered in "Ingresos". Pure rules: nothing here reads the database.
 */

export const PASS_STATUSES = ["issued", "used", "cancelled"] as const
export type PassStatus = (typeof PASS_STATUSES)[number]

export function isPassStatus(value: unknown): value is PassStatus {
  return (PASS_STATUSES as readonly unknown[]).includes(value)
}

export const MAX_NAME_LENGTH = 60
/** How many days ahead a pass can be made for. */
export const MAX_PASS_DAYS_AHEAD = 365

export function generatePassCode(pick?: (max: number) => number): string {
  return generateCode("PAS", pick)
}

export function normalizePassCode(input: string): string | null {
  return normalizeCodeWith("PAS", input)
}

/** "+57 300 123 4567" → "+573001234567"; null if it has fewer than 7 or more than 15 digits. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "")
  if (digits.length < 7 || digits.length > 15) return null
  return input.trim().startsWith("+") ? `+${digits}` : digits
}

export type PassTrip = { activity: VisitorActivity; people: number; climbers: number; nights: number }

const whole = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, Math.trunc(value))) : min

/** Rules of each activity (section 6.c): climbing and boulder are one day and everyone climbs. */
export function normalizeTrip(input: PassTrip): PassTrip {
  const activity = VISITOR_ACTIVITIES.includes(input.activity) ? input.activity : "escalada"
  const people = whole(input.people, 1, MAX_PEOPLE)
  if (activity !== "camping") return { activity, people, climbers: people, nights: 0 }
  return { activity, people, climbers: whole(input.climbers, 0, people), nights: whole(input.nights, 1, MAX_NIGHTS) }
}

/** What the group owes at the entrance with the prices of the moment. */
export function passTotal(trip: PassTrip, prices: { climbing: number; camping: number }): number {
  const { activity, people, nights } = normalizeTrip(trip)
  return calcVisitorTotal({ activity, people, nights, unitPrice: unitPriceFor(activity, prices) })
}

export type PassRow = {
  code: string
  activity: VisitorActivity
  people: number
  climbers: number
  nights: number
  arrivalDate: string
  status: PassStatus
  createdAt: string
}

/** What the team sees at the entrance: the trip, the emergency contact and who made the pass. */
export type GatePass = PassRow & { owner: string; emergencyName: string; emergencyPhone: string; total: number }
