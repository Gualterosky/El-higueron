import {
  Body,
  Equator,
  Horizon,
  Illumination,
  MoonPhase,
  NextLocalSolarEclipse,
  NextLunarEclipse,
  Observer,
  SearchAltitude,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonPhase,
  SearchRiseSet,
  type AstroTime,
} from "astronomy-engine"
import { toBogotaDate } from "@/lib/date"
import { addDays } from "./days"
import { PARK } from "./met"
import { PLANETS, type MoonName, type NightSky, type PlanetSight, type SkyEvent, type SkyEventKind } from "./types"

/**
 * Moon, planets and dates of the sky for the park, calculated here with astronomy-engine: no
 * API, no cost and valid for years. Clouds are the only thing that needs the forecast.
 */

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
const observer = new Observer(PARK.latitude, PARK.longitude, PARK.altitude)

/** A local hour of that date as an instant; 24 or more is after midnight. */
const at = (date: string, hour: number) => new Date(Date.parse(`${date}T05:00:00Z`) + hour * HOUR_MS)

function found(time: AstroTime | null, what: string): Date {
  if (!time) throw new Error(`[clima] ${what} not found`)
  return time.date
}

function position(body: Body, time: Date) {
  const equator = Equator(body, time, observer, true, true)
  return Horizon(time, observer, equator.ra, equator.dec, "normal")
}

/** Lit part of the moon at that instant, 0–100. */
function moonPercent(time: Date): number {
  return Math.round(Illumination(Body.Moon, time).phase_fraction * 100)
}

export function moonName(angle: number): MoonName {
  if (angle < 7 || angle > 353) return "new"
  if (angle < 84) return "waxingCrescent"
  if (angle < 96) return "firstQuarter"
  if (angle < 162) return "waxingGibbous"
  if (angle < 173) return "almostFull"
  if (angle <= 187) return "full"
  if (angle <= 198) return "almostFull"
  if (angle <= 264) return "waningGibbous"
  if (angle <= 276) return "lastQuarter"
  return "waningCrescent"
}

function moonUp(sunset: Date, sunrise: Date): { from: Date; to: Date }[] {
  const intervals: { from: Date; to: Date }[] = []
  let from: Date | null = position(Body.Moon, sunset).altitude > 0 ? sunset : null
  let cursor = sunset
  for (let guard = 0; guard < 4; guard++) {
    const days = (sunrise.getTime() - cursor.getTime()) / DAY_MS
    const next: AstroTime | null = days > 0 ? SearchRiseSet(Body.Moon, observer, from ? -1 : 1, cursor, days) : null
    if (!next) break
    if (from) {
      intervals.push({ from, to: next.date })
      from = null
    } else {
      from = next.date
    }
    cursor = new Date(next.date.getTime() + 60_000)
  }
  if (from) intervals.push({ from, to: sunrise })
  return intervals
}

/** Planets high enough to be seen over the mountains, the highest first. */
function planetsAt(time: Date): PlanetSight[] {
  return PLANETS.map((planet) => {
    const { altitude, azimuth } = position(Body[planet], time)
    return { planet, altitude: Math.round(altitude), azimuth: Math.round(azimuth) }
  })
    .filter((sight) => sight.altitude >= 12)
    .sort((a, b) => b.altitude - a.altitude)
}

/** The night that starts on that date. */
export function nightSky(date: string): NightSky {
  const noon = at(date, 12)
  const sunset = found(SearchRiseSet(Body.Sun, observer, -1, noon, 1), "sunset")
  const sunrise = found(SearchRiseSet(Body.Sun, observer, 1, noon, 1), "sunrise")
  const darkStart = found(SearchAltitude(Body.Sun, observer, -1, noon, 1, -18), "end of twilight")
  const darkEnd = found(SearchAltitude(Body.Sun, observer, 1, noon, 1, -18), "start of twilight")
  const evening = at(date, 20)
  const angle = MoonPhase(evening)
  const up = moonUp(sunset, sunrise)
  return {
    date,
    sunset,
    sunrise,
    darkStart,
    darkEnd,
    moon: {
      angle,
      percent: moonPercent(evening),
      name: moonName(angle),
      up,
      // From noon on: around full moon it rises a few minutes before sunset.
      rise: SearchRiseSet(Body.Moon, observer, 1, noon, (sunrise.getTime() - noon.getTime()) / DAY_MS)?.date ?? null,
      set: up.find(({ to }) => to < sunrise)?.to ?? null,
      upInEvening: up.some(({ from, to }) => from <= evening && to >= evening),
    },
    evening: planetsAt(at(date, 19)),
    dawn: planetsAt(at(date, 28.5)),
  }
}

/**
 * Best night of each meteor shower that is seen well from 4° north. The date changes one day at
 * most from year to year (International Meteor Organization calendar).
 */
const SHOWERS: { kind: SkyEventKind; month: number; day: number }[] = [
  { kind: "etaAquariids", month: 5, day: 5 },
  { kind: "perseids", month: 8, day: 12 },
  { kind: "orionids", month: 10, day: 21 },
  { kind: "geminids", month: 12, day: 13 },
]

const isSaturday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 6

function moonEvents(from: Date, until: Date): SkyEvent[] {
  const events: SkyEvent[] = []
  let nextFull = true
  for (const angle of [180, 0]) {
    let cursor = from
    for (;;) {
      const phase = SearchMoonPhase(angle, cursor, 40)
      if (!phase || phase.date > until) break
      const date = toBogotaDate(phase.date)
      const saturday = isSaturday(date)
      if (angle === 180 && (saturday || nextFull)) {
        events.push({ date, kind: saturday ? "fullMoonSaturday" : "fullMoon", at: phase.date, moonPercent: 100 })
      }
      if (angle === 0 && saturday) events.push({ date, kind: "newMoonSaturday", at: phase.date, moonPercent: 0 })
      if (angle === 180) nextFull = false
      cursor = new Date(phase.date.getTime() + 20 * DAY_MS)
    }
  }
  return events
}

function eclipseEvents(from: Date, until: Date): SkyEvent[] {
  const events: SkyEvent[] = []
  for (let lunar = SearchLunarEclipse(from); lunar.peak.date < until; lunar = NextLunarEclipse(lunar.peak)) {
    const at = lunar.peak.date
    // A penumbral eclipse is hardly noticed, and below the horizon there is nothing to see.
    if (lunar.kind === "penumbral" || position(Body.Moon, at).altitude < 10) continue
    events.push({ date: toBogotaDate(at), kind: lunar.kind === "total" ? "lunarTotal" : "lunarPartial", at, moonPercent: 100 })
  }
  for (
    let solar = SearchLocalSolarEclipse(from, observer);
    solar.peak.time.date < until;
    solar = NextLocalSolarEclipse(solar.peak.time, observer)
  ) {
    if (solar.peak.altitude < 5) continue
    const at = solar.peak.time.date
    const covered = Math.round(solar.obscuration * 100)
    events.push({ date: toBogotaDate(at), kind: covered >= 90 ? "solarBig" : "solarPartial", at, moonPercent: 0, covered })
  }
  return events
}

/** Dates worth planning for, from `today` on: a year of moons and showers, two of eclipses. */
export function skyEvents(today: string, limit = 12): SkyEvent[] {
  const from = at(today, 0)
  const year = new Date(from.getTime() + 366 * DAY_MS)
  const showers = SHOWERS.flatMap(({ kind, month, day }): SkyEvent[] => {
    const pad = (value: number) => String(value).padStart(2, "0")
    const date = [0, 1]
      .map((offset) => `${Number(today.slice(0, 4)) + offset}-${pad(month)}-${pad(day)}`)
      .find((candidate) => candidate >= today)
    if (!date) return []
    const best = at(date, 26)
    return [{ date, kind, at: best, moonPercent: moonPercent(best) }]
  })
  return [...moonEvents(from, year), ...showers, ...eclipseEvents(from, new Date(from.getTime() + 760 * DAY_MS))]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, limit)
}

/** Moon of each night of a calendar. Much cheaper than nightSky: one value per date. */
export function moonCalendar(from: string, days: number) {
  return Array.from({ length: days }, (_, index) => {
    const date = addDays(from, index)
    const evening = at(date, 20)
    const angle = MoonPhase(evening)
    return { date, angle, percent: moonPercent(evening), name: moonName(angle) }
  })
}
