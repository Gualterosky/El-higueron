export const CONTENT_SECTIONS = [
  "elLugar",
  "escalada",
  "muro",
  "boulder",
  "camping",
  "equipos",
  "visita",
  "galeria",
  "reservas",
  "tarifas",
  "logo",
  "formulario",
  "comunidad",
  "historia",
  "talleres",
  "evento",
] as const

export type ContentSection = (typeof CONTENT_SECTIONS)[number]

export type HiddenSections = Record<ContentSection, boolean>

export const DEFAULT_SITE_PRICES = {
  climbing: 8000,
  camping: 16000,
  parkingCar: 5000,
  parkingMotorcycle: 2000,
} as const

/**
 * Prices in COP, edited in Panel > Contenido: climbing per person per day, camping per person per
 * night (climbing included), and parking per vehicle for the whole stay (migration 0036).
 */
export type SitePrices = { climbing: number; camping: number; parkingCar: number; parkingMotorcycle: number }

/**
 * Season shown by the logo: "invierno" = green logo, "verano" = yellow logo.
 * The column is plain text, so always read it through `toSeason`.
 */
export const SEASONS = ["invierno", "verano"] as const

export type Season = (typeof SEASONS)[number]

export const DEFAULT_SEASON: Season = "invierno"

export function isSeason(value: unknown): value is Season {
  return (SEASONS as readonly unknown[]).includes(value)
}

export function toSeason(value: unknown): Season {
  return isSeason(value) ? value : DEFAULT_SEASON
}

/** Park opening hours, "HH:MM" in 24 h. Edited in Panel > Contenido (migration 0035). */
export type OpeningHours = {
  weekdays: { open: string; close: string }
  /** Saturdays, Sundays and public holidays. */
  weekends: { open: string; close: string }
}

export const DEFAULT_OPENING_HOURS: OpeningHours = {
  weekdays: { open: "07:00", close: "17:00" },
  weekends: { open: "07:00", close: "18:00" },
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

export function isTime(value: unknown): value is string {
  return typeof value === "string" && TIME_PATTERN.test(value)
}

/** Valid times, and each day opens before it closes. */
export function isOpeningHours(value: unknown): value is OpeningHours {
  if (!value || typeof value !== "object") return false
  const hours = value as OpeningHours
  return [hours.weekdays, hours.weekends].every(
    (day) => day && isTime(day.open) && isTime(day.close) && day.open < day.close,
  )
}

/** "07:00" → "7:00 a. m." (es) or "7:00 AM" (en). */
export function formatTime(value: string, locale: string): string {
  const [hours, minutes] = value.split(":").map(Number)
  const date = new Date(Date.UTC(2000, 0, 1, hours, minutes))
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CO", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(date)
}

export type AppSiteSettings = {
  season: Season
  maintenanceMode: boolean
  hiddenSections: HiddenSections
  prices: SitePrices
  campingCapacityPerNight: number | null
  openingHours: OpeningHours
}

export const DEFAULT_HIDDEN_SECTIONS: HiddenSections = {
  elLugar: false,
  escalada: false,
  muro: false,
  boulder: false,
  camping: false,
  equipos: false,
  visita: false,
  galeria: false,
  reservas: false,
  comunidad: false,
  tarifas: false,
  logo: false,
  formulario: false,
  // Drafts: hidden until they are turned on from the panel.
  historia: true,
  talleres: true,
  evento: true,
}

export function isContentSection(value: string): value is ContentSection {
  return (CONTENT_SECTIONS as readonly string[]).includes(value)
}
