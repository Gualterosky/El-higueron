import { isIsoDate } from "@/lib/date"
import { calcDepartureDate, calcReservationTotals, type ReservationTotals } from "@/lib/reservas/pricing"

/**
 * Checks of a booking written by chat. The AI only reads what the person said; dates, limits and
 * prices are decided here with the same rules as the booking form. Nothing is sent or saved.
 */

export type BookingWords = { arrivalDate: string | null; nights: number | null; people: number | null; tents: number | null }

export type BookingLimits = {
  today: string
  maxNights: number
  maxAdvanceDays: number
  maxPeople: number
  maxTents: number
  campingPrice: number
  tentPrice: number | null
}

export type BookingField = keyof BookingWords
export type BookingIssue = "pastDate" | "tooFar" | "nights" | "people" | "tents"

export type BookingDraft = {
  words: BookingWords
  departureDate: string | null
  missing: BookingField[]
  issues: BookingIssue[]
  totals: ReservationTotals | null
}

const FIELDS: BookingField[] = ["arrivalDate", "nights", "people", "tents"]

export function checkBooking(input: BookingWords, limits: BookingLimits): BookingDraft {
  const words: BookingWords = {
    ...input,
    arrivalDate: input.arrivalDate && isIsoDate(input.arrivalDate) ? input.arrivalDate : null,
  }
  const { arrivalDate, nights, people, tents } = words
  const missing = FIELDS.filter((field) => words[field] === null)
  const issues: BookingIssue[] = []
  // Same as the form: at least one day ahead.
  if (arrivalDate && arrivalDate <= limits.today) issues.push("pastDate")
  const lastDate = calcDepartureDate(limits.today, limits.maxAdvanceDays)
  if (arrivalDate && lastDate && arrivalDate > lastDate) issues.push("tooFar")
  if (nights !== null && (nights < 1 || nights > limits.maxNights)) issues.push("nights")
  if (people !== null && (people < 1 || people > limits.maxPeople)) issues.push("people")
  if (tents !== null && (tents < 0 || tents > Math.min(limits.maxTents, people ?? limits.maxTents))) issues.push("tents")

  const complete = nights !== null && people !== null && tents !== null && issues.length === 0
  return {
    words,
    departureDate: arrivalDate && nights !== null && !issues.includes("nights") ? calcDepartureDate(arrivalDate, nights) : null,
    missing,
    issues,
    totals: complete
      ? calcReservationTotals({
          people,
          nights,
          tents,
          entryPricePerPersonNight: limits.campingPrice,
          tentPricePerNight: limits.tentPrice,
        })
      : null,
  }
}
