import type { VisitorActivity } from "@/lib/ingresos/types"

const DAY_MS = 86_400_000

/** Nights between two ISO dates (YYYY-MM-DD). 0 or less when departure is not after entry. */
export function countNights(entryDate: string, departureDate: string): number {
  const start = Date.parse(`${entryDate}T00:00:00Z`)
  const end = Date.parse(`${departureDate}T00:00:00Z`)
  if (Number.isNaN(start) || Number.isNaN(end)) return 0
  return Math.round((end - start) / DAY_MS)
}

/** Departure date `nights` after an ISO date. */
export function addNights(entryDate: string, nights: number): string {
  return new Date(Date.parse(`${entryDate}T00:00:00Z`) + nights * DAY_MS).toISOString().slice(0, 10)
}

/**
 * Price the group should pay at `unitPrice`:
 * climbing and boulder = people × price per day (one day); camping = people × nights × price
 * per night (climbing included, it does not add anything).
 */
export function calcVisitorTotal(input: {
  activity: VisitorActivity
  people: number
  nights: number
  unitPrice: number
}): number {
  const { activity, people, nights, unitPrice } = input
  if (people <= 0 || unitPrice <= 0) return 0
  if (activity !== "camping") return people * unitPrice
  return people * Math.max(0, nights) * unitPrice
}

/** Tariff of each activity in the current site settings. */
export function unitPriceFor(activity: VisitorActivity, prices: { climbing: number; camping: number }): number {
  // Boulder has no tariff of its own: it is charged like climbing.
  return activity === "camping" ? prices.camping : prices.climbing
}
