/** Shared types of the weather and sky pages (system_architecture.md, section 44). No logic. */

/** One step of the forecast, already reduced to what the site uses. */
export type ForecastPoint = {
  /** ISO instant where the step starts. */
  time: string
  /** Hours it covers: 1 for the first two or three days, 6 afterwards. */
  hours: 1 | 6
  temp: number
  min: number | null
  max: number | null
  /** Rain in the whole step (mm). */
  rain: number
  /** Sky covered by clouds, 0–100. */
  clouds: number | null
  /** km/h */
  wind: number
}

export type Forecast = {
  /** When MET Norway made this forecast (ISO). It identifies the version of every AI text. */
  updatedAt: string
  points: ForecastPoint[]
}

/** One calendar day in Colombia. The night belongs to the date where it starts. */
export type DaySummary = {
  date: string
  /** 6 a.m. to 6 p.m.; null when those hours are already over. */
  day: { max: number; rain: number; wind: number; clouds: number | null } | null
  /** 6 p.m. to 6 a.m. of the next date. */
  night: { min: number; rain: number; clouds: number | null }
}

export const ACTIVITIES = ["climb", "camp", "stars", "dayWalk", "nightWalk"] as const
export type Activity = (typeof ACTIVITIES)[number]

export type Rating = "ideal" | "ok" | "poor"

/** `reason` is a key of the messages (Panel.beta.reasons). */
export type ActivityRating = { activity: Activity; rating: Rating; reason: string }

export const PLANETS = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"] as const
export type Planet = (typeof PLANETS)[number]

export const MOON_NAMES = [
  "new", "waxingCrescent", "firstQuarter", "waxingGibbous", "almostFull",
  "full", "waningGibbous", "lastQuarter", "waningCrescent",
] as const
export type MoonName = (typeof MOON_NAMES)[number]

export type PlanetSight = { planet: Planet; altitude: number; azimuth: number }

export type NightSky = {
  date: string
  sunset: Date
  sunrise: Date
  darkStart: Date
  darkEnd: Date
  moon: {
    /** 0 = new, 90 = first quarter, 180 = full, 270 = last quarter. */
    angle: number
    /** 0–100 */
    percent: number
    name: MoonName
    /** When it is above the horizon between sunset and sunrise. */
    up: { from: Date; to: Date }[]
    /** Between noon and sunrise. */
    rise: Date | null
    /** Between sunset and sunrise. */
    set: Date | null
    /** Above the horizon at 8 p.m. */
    upInEvening: boolean
  }
  evening: PlanetSight[]
  dawn: PlanetSight[]
}

export type SkyEventKind =
  | "fullMoon" | "fullMoonSaturday" | "newMoonSaturday"
  | "etaAquariids" | "perseids" | "orionids" | "geminids"
  | "lunarPartial" | "lunarTotal" | "solarPartial" | "solarBig"

export type SkyEvent = {
  date: string
  kind: SkyEventKind
  at: Date
  /** Moon that night, 0–100. */
  moonPercent: number
  /** Solar eclipses: how much of the sun is covered, 0–100. */
  covered?: number
}

/** What somebody of the team saw the next morning. */
export const OBSERVATIONS = ["rain", "fog", "stars", "wind", "wetRock", "dry"] as const
export type Observation = (typeof OBSERVATIONS)[number]

/** What the forecast said on the date itself, kept to compare with what happened. */
export type SavedNight = { rain: number; clouds: number | null; min: number }

export type NightRecord = { date: string; forecast: SavedNight | null; observed: Observation[] | null }
