import { skyEvents } from "./astro"
import { createFormat, type Format, type Translate } from "./format"
import { LIMITS } from "./ratings"
import type { PlanetSight } from "./types"
import { moonHours, moonView, placeInSky, type ForecastDay, type MoonView } from "./view"

/**
 * Page "Mr. Gaque": the part that does not need AI. Where each planet is and when there is a
 * good occasion to publish something are calculated here; the model only writes about it.
 */

/** A point of the drawing: x and y in % of the sky. */
export type SkyDot = { x: number; y: number; name: string; moon: boolean }
export type NightStep = { time: string; title: string; text: string; direction: string; dots: SkyDot[] }

const DIRECTIONS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"] as const

/** The view looks at the first planet; the others are drawn where they would be from there. */
function draw(sights: PlanetSight[], t: Translate): { dots: SkyDot[]; direction: string } {
  const facing = Math.round(sights[0].azimuth / 45) % 8
  const dots = sights.map(({ planet, altitude, azimuth }) => {
    const turn = ((azimuth - facing * 45 + 540) % 360) - 180
    // High in the sky, a big turn is a small distance.
    const spread = Math.cos((altitude * Math.PI) / 180)
    const x = Math.min(88, Math.max(12, 50 + (turn / 90) * 60 * spread))
    return { x: Math.round(x), y: Math.round(88 - altitude * 0.82), name: t(`planets.${planet}`), moon: false }
  })
  // Two names on the same place cannot be read: move the second one to the side.
  dots.forEach((dot, index) => {
    if (dots.slice(0, index).some((other) => Math.abs(other.x - dot.x) < 22 && Math.abs(other.y - dot.y) < 14)) {
      dot.x = dot.x < 50 ? dot.x + 26 : dot.x - 26
    }
  })
  return { dots, direction: t("guide.facing", { direction: t(`directions.${DIRECTIONS[facing]}`) }) }
}

/** The steps of the night guide, each one with a text that works without AI. */
export function nightSteps({ summary, sky }: ForecastDay, t: Translate, locale: string): NightStep[] {
  const f = createFormat(locale)
  const clouds = summary.night.clouds ?? 100
  const evening = f.clock(new Date(`${summary.date}T19:00:00-05:00`))
  const eight = f.clock(new Date(`${summary.date}T20:00:00-05:00`))
  const dawn = f.clock(new Date(`${summary.date}T04:30:00-05:00`))
  const steps: NightStep[] = []
  const planetStep = (key: "evening" | "dawn", hour: string, sights: PlanetSight[]) => {
    if (!sights.length) return
    const names = f.list(sights.map(({ planet }) => t(`planets.${planet}`)))
    steps.push({
      time: hour,
      title: t(`guide.${key}.title`, { planets: names }),
      text: t(`guide.${key}.text`, {
        planets: f.capital(f.list(sights.map((sight) => `${t(`planets.${sight.planet}`)}, ${placeInSky(sight, t)}`))),
      }),
      ...draw(sights, t),
    })
  }

  if (clouds > LIMITS.cloudy) {
    steps.push({ time: evening, title: t("guide.cloudy.title"), text: t("guide.cloudy.text", { clouds }), direction: t("guide.anywhere"), dots: [] })
  }
  planetStep("evening", evening, sky.evening.slice(0, 3))
  if (sky.moon.upInEvening && sky.moon.percent >= 5) {
    const name = t(`moon.${sky.moon.name}`)
    steps.push({
      time: eight,
      title: t("guide.moon.title"),
      text: t("guide.moon.text", { percent: sky.moon.percent, hours: moonHours(sky, t, f) }),
      direction: name,
      dots: [{ x: 50, y: 42, name, moon: true }],
    })
  } else {
    steps.push({ time: eight, title: t("guide.dark.title"), text: t("guide.dark.text"), direction: t("guide.anywhere"), dots: [] })
  }
  planetStep("dawn", dawn, sky.dawn.slice(0, 3))
  return steps
}

export const OCCASIONS = ["dryWeekend", "fullMoon", "event"] as const
export type OccasionId = (typeof OCCASIONS)[number]
export type Occasion = { id: OccasionId; name: string; why: string; photo: "tentBlue" | "mountainAfternoon" | "firepitLogs" }

/** Good moments to publish something, found with the forecast and the moon. */
export function findOccasions(days: ForecastDay[], today: string, t: Translate, f: Format): Occasion[] {
  const occasions: Occasion[] = []
  const saturday = days.find(
    ({ summary }) =>
      new Date(`${summary.date}T00:00:00Z`).getUTCDay() === 6 &&
      (summary.day?.rain ?? 0) < LIMITS.climbOk &&
      summary.night.rain < LIMITS.campOk,
  )
  const details = (day: ForecastDay) => ({
    day: f.day(day.summary.date).short,
    max: day.summary.day?.max ?? 0,
    min: day.summary.night.min,
  })
  if (saturday) {
    occasions.push({ id: "dryWeekend", name: t("occasions.dryWeekend.name"), why: t("occasions.dryWeekend.why", details(saturday)), photo: "tentBlue" })
  }
  const events = skyEvents(today)
  const moon = events.find(({ kind }) => kind === "fullMoon" || kind === "fullMoonSaturday")
  if (moon) {
    occasions.push({ id: "fullMoon", name: t("occasions.fullMoon.name"), why: t("occasions.fullMoon.why", { day: f.day(moon.date).long }), photo: "mountainAfternoon" })
  }
  const event = events.find(({ kind, date }) => kind === "fullMoonSaturday" && date !== moon?.date)
  if (event) {
    occasions.push({ id: "event", name: t("occasions.event.name"), why: t("occasions.event.why", { day: f.day(event.date).long }), photo: "firepitLogs" })
  }
  return occasions
}

export type GaqueDay = { date: string; short: string; long: string; moon: MoonView; steps: NightStep[]; data: string }

export function gaqueDays(days: ForecastDay[], t: Translate, locale: string): GaqueDay[] {
  const f = createFormat(locale)
  return days.map((day) => {
    const { summary, sky } = day
    const { short, long } = f.day(summary.date)
    return {
      date: summary.date,
      short: f.capital(short),
      long,
      moon: moonView(sky.moon, t),
      steps: nightSteps(day, t, locale),
      data: t(summary.day ? "explain.data" : "explain.dataNight", {
        rain: f.number(summary.day?.rain ?? summary.night.rain),
        max: summary.day?.max ?? 0,
        min: summary.night.min,
        wind: summary.day?.wind ?? 0,
        clouds: summary.night.clouds ?? 0,
        moon: sky.moon.percent,
      }),
    }
  })
}
