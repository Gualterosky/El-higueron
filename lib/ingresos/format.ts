import type { VisitorEntryRow } from "@/lib/ingresos/types"

/** Display helpers of the "Ingresos" panel (pure, safe in the browser). */

export const COP_FORMATTER = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
})

export function formatCop(value: number): string {
  return COP_FORMATTER.format(value)
}

/** "2026-12-05" → "05/12/2026". */
export function formatIsoDate(date: string | null | undefined): string {
  if (!date) return "—"
  const [year, month, day] = date.split("-")
  if (!year || !month || !day) return date
  return `${day}/${month}/${year}`
}

/** "2026-12-05" → "sábado, 5 de diciembre de 2026" (es) / "Saturday, December 5, 2026" (en). */
export function formatLongDate(date: string, locale: string): string {
  const ms = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(ms)) return date
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(ms))
}

/** "2026-12" → "dic 2026". */
export function formatMonthLabel(month: string, locale: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return month
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CO", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)))
}

const BOGOTA_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Bogota",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

/** Current time in Colombia as "HH:MM" (the default arrival time of the form). */
export function bogotaNowTime(): string {
  return BOGOTA_TIME.format(new Date())
}

/** How the panel labels a group: climbing only, boulder, camping that climbed, camping only. */
export type VisitorKind = "soloClimbing" | "boulder" | "campingAndClimbing" | "campingOnly"

export function visitorKind(entry: Pick<VisitorEntryRow, "activity" | "climbers">): VisitorKind {
  if (entry.activity === "escalada") return "soloClimbing"
  if (entry.activity === "boulder") return "boulder"
  return entry.climbers > 0 ? "campingAndClimbing" : "campingOnly"
}

export const KIND_COLORS: Record<VisitorKind, string> = {
  soloClimbing: "#2f4a3c",
  boulder: "#5b7fa6",
  campingAndClimbing: "#e07a3e",
  campingOnly: "#d4a373",
}
