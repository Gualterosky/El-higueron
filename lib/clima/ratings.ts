import { ACTIVITIES, type Activity, type ActivityRating, type DaySummary, type NightSky, type Rating } from "./types"

/**
 * Rules that rate a day for each activity (section 44.4). No AI: the same numbers always give
 * the same answer, for both Beta pages. "poor" means "not recommended", never "closed".
 * `reason` is a key of Panel.beta.reasons.
 */

export const LIMITS = {
  /** Rain by day (mm) from which the rock may be wet. */
  climbPoor: 1,
  climbOk: 0.5,
  /** Rain at night (mm). */
  campPoor: 3,
  campOk: 0.5,
  /** °C: below this the night is dry but cold. */
  coldNight: 9,
  walkPoor: 5,
  walkOk: 1,
  /** % of clouds in the evening. */
  cloudy: 50,
  clear: 25,
  /** % of the moon that is lit. */
  brightMoon: 60,
  darkMoon: 40,
} as const

type Verdict = [Rating, string]

const RULES: Record<Activity, (day: DaySummary, sky: NightSky) => Verdict | null> = {
  climb: ({ day }) => {
    if (!day) return null
    if (day.rain >= LIMITS.climbPoor) return ["poor", "climbWet"]
    return day.rain >= LIMITS.climbOk ? ["ok", "climbDrizzle"] : ["ideal", "climbDry"]
  },
  camp: ({ night }) => {
    if (night.rain >= LIMITS.campPoor) return ["poor", "campRain"]
    if (night.rain >= LIMITS.campOk) return ["ok", "campDrizzle"]
    return night.min < LIMITS.coldNight ? ["ok", "campCold"] : ["ideal", "campDry"]
  },
  stars: ({ night }, { moon }) => {
    if (night.clouds === null) return null
    if (night.clouds > LIMITS.cloudy) return ["poor", "starsCloudy"]
    const dark = moon.percent <= LIMITS.darkMoon || !moon.upInEvening
    if (!dark) return ["ok", "starsMoon"]
    return night.clouds <= LIMITS.clear ? ["ideal", "starsClear"] : ["ok", "starsPartly"]
  },
  dayWalk: ({ day }) => {
    if (!day) return null
    if (day.rain >= LIMITS.walkPoor) return ["poor", "walkRain"]
    return day.rain >= LIMITS.walkOk ? ["ok", "walkDrizzle"] : ["ideal", "walkDry"]
  },
  nightWalk: ({ night }, { moon }) => {
    if (night.clouds === null) return null
    if (night.rain >= LIMITS.campOk) return ["poor", "nightWalkRain"]
    if (night.clouds > LIMITS.cloudy) return ["poor", "nightWalkCloudy"]
    const lit = moon.percent >= LIMITS.brightMoon && moon.upInEvening
    return lit ? ["ideal", "nightWalkMoon"] : ["ok", "nightWalkDark"]
  },
}

/** Activities whose hours are already over today are left out. */
export function rateDay(day: DaySummary, sky: NightSky): ActivityRating[] {
  return ACTIVITIES.flatMap((activity) => {
    const verdict = RULES[activity](day, sky)
    return verdict ? [{ activity, rating: verdict[0], reason: verdict[1] }] : []
  })
}
