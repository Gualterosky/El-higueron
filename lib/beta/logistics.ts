/**
 * Cupos de carro and Calendario de cupos (Beta, system_architecture.md section 45.10): logistics
 * for the team. Pure rules; the reads are in `ops-queries.ts`.
 */

export const PARKING_KINDS = ["car", "motorcycle"] as const
export type ParkingKind = (typeof PARKING_KINDS)[number]
export const isParkingKind = (value: string): value is ParkingKind => (PARKING_KINDS as readonly string[]).includes(value)

export const MAX_LABEL_LENGTH = 60
export const MAX_NOTE_LENGTH = 200
export const MAX_PARKING_CAPACITY = 200
export const PARKING_SETTING_KEY = "parking_capacity"
/** How many days ahead the parking board and the calendar look. */
export const PARKING_DAYS = 14
export const CALENDAR_DAYS = 60

const DAY_MS = 86_400_000

/** The ISO date `days` after another one. */
export function addDaysIso(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

/** `count` consecutive dates starting at `start`. */
export function dateRange(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDaysIso(start, index))
}

/** Whole nights between two ISO dates; 0 when they are the same or reversed. */
export function nightsBetween(arrival: string, departure: string): number {
  const nights = Math.round((Date.parse(`${departure}T00:00:00Z`) - Date.parse(`${arrival}T00:00:00Z`)) / DAY_MS)
  return Number.isFinite(nights) && nights > 0 ? nights : 0
}

/** Cars (motorcycles do not take a car place) against the places of the parking lot. */
export function parkingFree(capacity: number | null, vehicles: { kind: string }[]): number | null {
  if (capacity === null) return null
  return capacity - vehicles.filter((vehicle) => vehicle.kind === "car").length
}

export type NightLevel = "unknown" | "free" | "few" | "almost" | "full"

/** How full a night is: half or more left is "free", a fifth or more is "few", the rest "almost". */
export function nightLevel(remaining: number | null, capacity: number | null): NightLevel {
  if (capacity === null || remaining === null || capacity <= 0) return "unknown"
  if (remaining <= 0) return "full"
  const share = remaining / capacity
  return share >= 0.5 ? "free" : share >= 0.2 ? "few" : "almost"
}

export type CalendarReservation = {
  id: string
  name: string
  contact: string
  people: number
  tents: number
  status: string
  arrivalDate: string
  departureDate: string
}

/** Who arrives, who leaves and who sleeps at the park on one date (the departure day is not a night). */
export function movementsOn(reservations: CalendarReservation[], date: string) {
  return {
    arriving: reservations.filter((row) => row.arrivalDate === date),
    leaving: reservations.filter((row) => row.departureDate === date),
    sleeping: reservations.filter((row) => row.arrivalDate <= date && row.departureDate > date),
  }
}
