export const CONTENT_SECTIONS = [
  "escalada",
  "muro",
  "boulder",
  "camping",
  "equipos",
  "visita",
  "galeria",
  "reservas",
  "comunidad",
] as const

export type ContentSection = (typeof CONTENT_SECTIONS)[number]

export type HiddenSections = Record<ContentSection, boolean>

export const DEFAULT_SITE_PRICES = {
  climbing: 8000,
  camping: 16000,
} as const

/** Entry fees in COP: climbing per person, camping per person per night. */
export type SitePrices = { climbing: number; camping: number }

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

export type AppSiteSettings = {
  season: Season
  maintenanceMode: boolean
  hiddenSections: HiddenSections
  prices: SitePrices
  campingCapacityPerNight: number | null
}

export const DEFAULT_HIDDEN_SECTIONS: HiddenSections = {
  escalada: false,
  muro: false,
  boulder: false,
  camping: false,
  equipos: false,
  visita: false,
  galeria: false,
  reservas: false,
  comunidad: false,
}

export function isContentSection(value: string): value is ContentSection {
  return (CONTENT_SECTIONS as readonly string[]).includes(value)
}
