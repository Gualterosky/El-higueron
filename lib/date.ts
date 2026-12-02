import { z } from "zod"

/**
 * Calendar-date helpers (YYYY-MM-DD strings). The site operates in Colombia:
 * never use `new Date().toISOString()` to get "today", because UTC is already
 * on the next day from 7 p.m. Bogotá time onwards.
 */

const BOGOTA_DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** Calendar date in Colombia for a given instant. */
export function toBogotaDate(instant: Date): string {
  const parts = BOGOTA_DATE.formatToParts(instant)
  const part = (key: string) => parts.find((item) => item.type === key)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")}`
}

export function bogotaToday(): string {
  return toBogotaDate(new Date())
}

/** Colombia is always UTC-5: it has no daylight saving time. */
const BOGOTA_OFFSET = "-05:00"
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000

/** Stored instant (ISO) → value of a `datetime-local` input, in Colombia time. */
export function isoToBogotaInput(iso: string): string {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return ""
  return new Date(time - BOGOTA_OFFSET_MS).toISOString().slice(0, 16)
}

/** Value of a `datetime-local` input, read as Colombia time → ISO instant. */
export function bogotaInputToIso(value: string): string {
  const time = Date.parse(`${value}${BOGOTA_OFFSET}`)
  return Number.isNaN(time) ? "" : new Date(time).toISOString()
}

/** True only for real calendar dates ("2026-02-31" is rejected). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const isoDateSchema = z.string().refine(isIsoDate, "invalid_date")

/** Date of something that already happened (visit, ascent): today or earlier. */
export const pastOrTodayDateSchema = isoDateSchema.refine(
  (value) => value <= bogotaToday(),
  "future_date",
)
