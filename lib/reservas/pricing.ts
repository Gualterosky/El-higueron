/**
 * Camping reservation pricing. Pure (no DB, no env) so the client form, the
 * server action and the email templates share exactly the same numbers.
 */

/** Entry fee, COP per person per night. Single source of truth for the site's form. */
export const CAMPING_PRICE_PER_PERSON_NIGHT = 16000

export const MAX_NIGHTS = 30
export const MAX_PEOPLE = 50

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
  tentPricePerNight: number | null
}): ReservationTotals {
  const people = Math.max(0, input.people)
  const nights = Math.max(0, input.nights)
  const tents = Math.max(0, input.tents)
  const entryTotal = people * nights * CAMPING_PRICE_PER_PERSON_NIGHT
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
