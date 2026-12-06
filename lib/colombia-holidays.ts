/**
 * Public holidays in Colombia (Ley 51 de 1983, "Ley Emiliani"), as ISO dates.
 * Pure date math in UTC: no timezone drift. Used to tell weekends and holidays
 * apart from weekdays (the park opens with the weekend schedule on both).
 */

const DAY_MS = 86_400_000

function iso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/** Easter Sunday (Anonymous Gregorian algorithm). */
function easterSunday(year: number): number {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return Date.UTC(year, month - 1, day)
}

/** Moves a date to the next Monday unless it already is one. */
function nextMonday(ms: number): number {
  const weekday = new Date(ms).getUTCDay() // 0 = Sunday, 1 = Monday
  const shift = (8 - weekday) % 7
  return ms + shift * DAY_MS
}

const cache = new Map<number, Set<string>>()

export function colombianHolidays(year: number): Set<string> {
  const cached = cache.get(year)
  if (cached) return cached

  const fixed = [
    [1, 1],
    [5, 1],
    [7, 20],
    [8, 7],
    [12, 8],
    [12, 25],
  ].map(([month, day]) => Date.UTC(year, month - 1, day))

  const movable = [
    [1, 6],
    [3, 19],
    [6, 29],
    [8, 15],
    [10, 12],
    [11, 1],
    [11, 11],
  ].map(([month, day]) => nextMonday(Date.UTC(year, month - 1, day)))

  const easter = easterSunday(year)
  const fromEaster = [
    easter - 3 * DAY_MS, // Jueves Santo
    easter - 2 * DAY_MS, // Viernes Santo
    easter + 43 * DAY_MS, // Ascensión (lunes)
    easter + 64 * DAY_MS, // Corpus Christi (lunes)
    easter + 71 * DAY_MS, // Sagrado Corazón (lunes)
  ]

  const days = new Set([...fixed, ...movable, ...fromEaster].map(iso))
  cache.set(year, days)
  return days
}

export function isColombianHoliday(isoDate: string): boolean {
  const year = Number(isoDate.slice(0, 4))
  if (!Number.isInteger(year) || year < 1984) return false
  return colombianHolidays(year).has(isoDate)
}

/** Saturday, Sunday or public holiday: the days the park keeps its weekend schedule. */
export function isWeekendOrHoliday(isoDate: string): boolean {
  const ms = Date.parse(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(ms)) return false
  const weekday = new Date(ms).getUTCDay()
  return weekday === 0 || weekday === 6 || isColombianHoliday(isoDate)
}
