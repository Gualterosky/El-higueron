/**
 * Day names of an ISO date ("2026-12-19"), without `Intl`: month and day names are written
 * differently by Node and by each browser and cause hydration errors (lib/format-date.ts).
 */

export const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number]

/** Day of the week of a calendar date, the same in every time zone. */
export function weekdayKey(isoDate: string): WeekdayKey {
  return WEEKDAY_KEYS[new Date(`${isoDate}T12:00:00Z`).getUTCDay()]
}

/** "2026-12-19" → "19/12/2026" (Spanish) or "12/19/2026" (English). */
export function dayLabel(isoDate: string, locale: string): string {
  const [year, month, day] = isoDate.split("-")
  return locale === "en" ? `${month}/${day}/${year}` : `${day}/${month}/${year}`
}
