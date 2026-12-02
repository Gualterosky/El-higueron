/**
 * Texts for dates and times shown on screen. Server and browser must print the
 * same text, so the language comes from the site and the time zone is always
 * Colombia. Only numbers and a 24-hour clock: month names and "a. m./p. m." can
 * be written differently by Node and by each browser.
 *
 * Never use `toLocaleDateString()` without a language and time zone in a
 * component: it causes hydration errors and can show the wrong day.
 */

type DateInput = Date | string | number

const TIME_ZONE = "America/Bogota"

const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
}

const DATE_FORMATTERS = {
  es: new Intl.DateTimeFormat("es-CO", DATE_OPTIONS),
  en: new Intl.DateTimeFormat("en-US", DATE_OPTIONS),
}

const TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

/** "2/12/2026" in Spanish, "12/2/2026" in English. */
export function formatDate(value: DateInput, locale: string): string {
  return DATE_FORMATTERS[locale === "en" ? "en" : "es"].format(new Date(value))
}

/** "14:05" */
export function formatTime(value: DateInput): string {
  return TIME_FORMATTER.format(new Date(value))
}

/** "2/12/2026, 14:05" */
export function formatDateTime(value: DateInput, locale: string): string {
  return `${formatDate(value, locale)}, ${formatTime(value)}`
}
