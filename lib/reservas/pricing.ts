/**
 * Pure camping reservation calculations. Prices come from site settings, so
 * callers must provide the current rate or the rate captured for a booking.
 */

export const MAX_NIGHTS = 30
export const MAX_PEOPLE = 50

export function bogotaToday(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date())
  const part = (key: string) => parts.find((item) => item.type === key)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")}`
}

export function listCampingNights(arrivalDate: string, nights: number): string[] {
  if (!Number.isInteger(nights) || nights < 1 || nights > MAX_NIGHTS) return []
  const departure = calcDepartureDate(arrivalDate, nights)
  if (!departure) return []
  const first = Date.parse(`${arrivalDate}T00:00:00Z`)
  if (new Date(first).toISOString().slice(0, 10) !== arrivalDate) return []
  return Array.from({ length: nights }, (_, index) =>
    new Date(first + index * 86_400_000).toISOString().slice(0, 10))
}

/** Adds `nights` to an ISO date (YYYY-MM-DD) using UTC math (no timezone drift). */
export function calcDepartureDate(arrivalIso: string, nights: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(arrivalIso) || !Number.isInteger(nights) || nights < 1) return null
  const date = new Date(`${arrivalIso}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  date.setUTCDate(date.getUTCDate() + nights)
  return date.toISOString().slice(0, 10)
}

export type ReservationTotals = {
  entryTotal: number
  /** null when tents were requested but their price is not defined yet. */
  tentTotal: number | null
  /** Entry + known tent total (tents with unknown price are excluded). */
  total: number
  tentPriceKnown: boolean
}

export function calcReservationTotals(input: {
  people: number
  nights: number
  tents: number
  entryPricePerPersonNight: number
  tentPricePerNight: number | null
}): ReservationTotals {
  const people = Math.max(0, input.people)
  const nights = Math.max(0, input.nights)
  const tents = Math.max(0, input.tents)
  const entryTotal = people * nights * input.entryPricePerPersonNight
  const tentPriceKnown = tents === 0 || input.tentPricePerNight != null
  const tentTotal =
    tents === 0 ? 0 : input.tentPricePerNight != null ? tents * nights * input.tentPricePerNight : null
  return { entryTotal, tentTotal, total: entryTotal + (tentTotal ?? 0), tentPriceKnown }
}

export function formatCop(value: number, locale: "es" | "en" = "es"): string {
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value)
}
