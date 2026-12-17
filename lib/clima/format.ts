import { formatTime as clock24 } from "@/lib/format-date"
import { formatTime as clock12 } from "@/lib/site-settings/types"

/**
 * Texts for dates, hours and numbers. Server only in practice: the pages receive them already
 * written, so Node and the browser can never print them differently (see lib/format-date.ts).
 */

export type Translate = (key: string, values?: Record<string, string | number>) => string

/** A sentence that ends in "2:14 a. m." already has its period: without this it would have two. */
export function tidyTexts(translate: Translate): Translate {
  return (key, values) => translate(key, values).replace(/([ap]\.\s?m\.)\./g, "$1")
}

export type DayLabels = {
  /** "Sáb" */
  weekdayShort: string
  /** 19 */
  number: number
  /** "Sábado 19 de diciembre" */
  long: string
  /** "sábado 19" (inside a sentence) */
  short: string
  /** "dic 2026" */
  month: string
}

export function createFormat(locale: string) {
  const isEn = locale === "en"
  const tag = isEn ? "en-US" : "es-CO"
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tag, { timeZone: "UTC", ...options })
  const weekdayLong = part({ weekday: "long" })
  const weekdayShort = part({ weekday: "short" })
  const monthLong = part({ month: "long" })
  const monthShort = part({ month: "short" })
  const decimal = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 })
  const list = new Intl.ListFormat(isEn ? "en" : "es", { type: "conjunction" })
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

  return {
    day(date: string): DayLabels {
      const value = new Date(`${date}T00:00:00Z`)
      const number = value.getUTCDate()
      const weekday = weekdayLong.format(value)
      const month = monthLong.format(value)
      return {
        weekdayShort: capital(weekdayShort.format(value).replace(".", "")),
        number,
        long: isEn ? `${weekday}, ${month} ${number}` : capital(`${weekday} ${number} de ${month}`),
        short: `${weekday} ${number}`,
        month: `${monthShort.format(value).replace(".", "")} ${value.getUTCFullYear()}`,
      }
    },
    /** Colombia time: "7:03 p. m." or "7:03 PM". */
    clock: (instant: Date) => clock12(clock24(instant), locale),
    number: (value: number) => decimal.format(value),
    list: (items: string[]) => list.format(items),
    capital,
  }
}

export type Format = ReturnType<typeof createFormat>
