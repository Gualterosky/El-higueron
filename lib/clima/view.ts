import { moonCalendar, nightSky, skyEvents } from "./astro"
import { summarizeDays } from "./days"
import { createFormat, type Format, type Translate } from "./format"
import { LIMITS, rateDay } from "./ratings"
import type { Activity, DaySummary, Forecast, NightRecord, NightSky, PlanetSight, Rating } from "./types"
import { ACTIVITIES } from "./types"

/**
 * Page "Clima y cielo" (no AI): turns numbers into the texts of the screen. Everything comes out
 * ready to show, so the browser only draws. `t` is the namespace Panel.beta.
 */

export type WeatherIconName = "sun" | "partly" | "cloud" | "rain"
export type Fact = { label: string; value: string }

export type RatingView = { activity: Activity; name: string; rating: Rating; label: string; reason: string }
export type MoonView = { angle: number; percent: number; name: string }

export type DayView = {
  date: string
  weekdayShort: string
  number: number
  long: string
  short: string
  max: string
  min: string
  icon: WeatherIconName
  summary: string
  facts: Fact[]
  ratings: RatingView[]
  moon: MoonView
  night: {
    text: string
    dark: string
    /** % of the bar that goes from 6 p.m. to 6 a.m. */
    darkBar: Bar
    moon: string
    moonBars: Bar[]
    evening: string
    dawn: string
  }
  packing: { title: string; why: string }[]
  rock: { name: string; note: string; state: "dry" | "check" | "unknown"; label: string }[]
  /** Weather of the reminder email for a booking of that night. */
  email: { day: string; night: string; moon: string; tip: string }
}

type Bar = { left: number; width: number }

export type CalendarCell = {
  date: string
  number: string
  label: string
  title: string
  moon: MoonView
  moonText: string
  min: string | null
  rain: string | null
  tip: string
}

export type EventView = { date: string; number: number; month: string; title: string; text: string }

/** One date of the forecast with its sky: the base of every Beta page. */
export type ForecastDay = { summary: DaySummary; sky: NightSky }

export function forecastDays(forecast: Forecast, now: Date = new Date()): ForecastDay[] {
  return summarizeDays(forecast, now).map((summary) => ({ summary, sky: nightSky(summary.date) }))
}

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()
/** The home page shows Friday too: many people arrive that night. */
const isLongWeekend = (date: string) => [5, 6, 0].includes(weekday(date))

export function moonView(moon: { angle: number; percent: number; name: string }, t: Translate): MoonView {
  return { angle: Math.round(moon.angle * 10) / 10, percent: moon.percent, name: t(`moon.${moon.name}`) }
}

/** "hasta las 2:14 a. m.", "toda la noche"… */
export function moonHours({ moon, sunset, sunrise }: NightSky, t: Translate, f: Format): string {
  if (!moon.up.length) return t("moonHours.none")
  const [first] = moon.up
  const last = moon.up[moon.up.length - 1]
  const fromStart = first.from <= sunset
  const toEnd = last.to >= sunrise
  if (moon.up.length === 1 && fromStart && toEnd) return t("moonHours.all")
  if (fromStart) return t("moonHours.until", { time: f.clock(first.to) })
  if (toEnd) return t("moonHours.from", { time: f.clock(first.from) })
  return t("moonHours.between", { from: f.clock(first.from), to: f.clock(last.to) })
}

export function rateView({ summary, sky }: ForecastDay, t: Translate, f: Format): RatingView[] {
  const values = {
    rain: f.number(summary.day?.rain ?? 0),
    nightRain: f.number(summary.night.rain),
    wind: summary.day?.wind ?? 0,
    max: summary.day?.max ?? 0,
    min: summary.night.min,
    clouds: summary.night.clouds ?? 0,
    percent: sky.moon.percent,
    moon: moonHours(sky, t, f),
  }
  return rateDay(summary, sky).map(({ activity, rating, reason }) => ({
    activity,
    name: t(`activities.${activity}`),
    rating,
    label: t(`ratings.${rating}`),
    reason: t(`reasons.${reason}`, values),
  }))
}

export function dayFacts({ summary, sky }: ForecastDay, t: Translate, f: Format): Fact[] {
  const { day, night } = summary
  return [
    {
      label: t(day ? "facts.temperature" : "facts.min"),
      value: day ? `${day.max}° / ${night.min}°` : `${night.min}°`,
    },
    day
      ? { label: t("facts.rainDay"), value: `${f.number(day.rain)} mm` }
      : { label: t("facts.rainNight"), value: `${f.number(night.rain)} mm` },
    { label: t("facts.clouds"), value: night.clouds === null ? "—" : `${night.clouds} %` },
    day
      ? { label: t("facts.wind"), value: `${day.wind} km/h` }
      : { label: t("facts.moon"), value: `${sky.moon.percent} %` },
  ]
}

function iconFor({ day, night }: DaySummary): WeatherIconName {
  if ((day ? day.rain : night.rain) >= 1) return "rain"
  const clouds = (day ? day.clouds : night.clouds) ?? 50
  if (clouds >= 85) return "cloud"
  return clouds <= 20 ? "sun" : "partly"
}

function summaryKey({ day, night }: DaySummary): string {
  const cloudy = (night.clouds ?? 100) > LIMITS.cloudy
  if (!day) return cloudy ? "tonightCloudy" : "tonightClear"
  if (day.rain >= LIMITS.walkPoor) return "heavyRain"
  if (day.rain >= LIMITS.climbPoor) return "lightRain"
  return cloudy ? "dryCloudyNight" : "dryClearEvening"
}

function nightText({ summary, sky }: ForecastDay, t: Translate, f: Format): string {
  const { clouds } = summary.night
  const values = { clouds: clouds ?? 0, moon: moonHours(sky, t, f) }
  if (clouds === null || clouds > LIMITS.cloudy) return t("night.cloudy", values)
  if (sky.moon.percent >= 95) return t("night.fullMoon", values)
  if (sky.moon.percent > LIMITS.darkMoon && sky.moon.upInEvening) return t("night.someMoon", values)
  return t("night.dark", values)
}

const DIRECTIONS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"] as const

/** "muy alto, hacia el occidente" */
export function placeInSky({ altitude, azimuth }: PlanetSight, t: Translate): string {
  if (altitude >= 80) return t("place.overhead")
  const direction = t(`directions.${DIRECTIONS[Math.round(azimuth / 45) % 8]}`)
  return t(altitude >= 50 ? "place.high" : altitude >= 25 ? "place.middle" : "place.low", { direction })
}

export function planetsText(sights: PlanetSight[], t: Translate, f: Format): string {
  if (!sights.length) return t("night.noPlanets")
  return f.capital(
    f.list(sights.map((sight) => t("night.planet", { name: t(`planets.${sight.planet}`), place: placeInSky(sight, t) }))),
  )
}

/** Place of two instants in a bar from 6 p.m. to 6 a.m. (12 h). */
function bar(date: string, from: Date, to: Date): Bar {
  const start = Date.parse(`${date}T23:00:00Z`)
  const percent = (time: Date) => Math.min(100, Math.max(0, ((time.getTime() - start) / 43_200_000) * 100))
  const left = percent(from)
  return { left: Math.round(left * 10) / 10, width: Math.round((percent(to) - left) * 10) / 10 }
}

function packing({ summary, sky }: ForecastDay, t: Translate, f: Format) {
  const { day, night } = summary
  const rain = f.number((day?.rain ?? 0) + night.rain)
  const wet = (day?.rain ?? 0) + night.rain >= 1
  const item = (key: string, values?: Record<string, string | number>, why = "why") => ({
    title: t(`packing.${key}.title`),
    why: t(`packing.${key}.${why}`, values),
  })
  return [
    item("sleepingBag", { min: night.min }),
    day ? item("layers", { max: day.max, min: night.min }) : item("layers", { min: night.min }, "whyNight"),
    item("headlamp", { moon: moonHours(sky, t, f) }, sky.moon.percent >= 95 ? "whyFull" : "why"),
    wet ? item("raincoat", { rain }) : item("lightRaincoat"),
    item("sunscreen"),
    (night.clouds ?? 100) <= LIMITS.cloudy ? item("binoculars") : item("boardGames"),
  ]
}

/**
 * Rain of that day plus the day and night before. Only two routes have a note of the team about
 * water (messages, Muro.routes); for the others nobody has said how fast they dry.
 */
function rock(days: ForecastDay[], index: number, t: Translate, f: Format): DayView["rock"] {
  const before = days[index - 1]?.summary
  const rain = (days[index].summary.day?.rain ?? 0) + (before ? (before.day?.rain ?? 0) + before.night.rain : 0)
  const wet = rain >= LIMITS.climbPoor
  const row = (key: string, state: "dry" | "check" | "unknown") => ({
    name: t(`rock.${key}.name`),
    note: t(`rock.${key}.note`, { rain: f.number(rain) }),
    state,
    label: t(`rock.states.${state}`),
  })
  return [
    row("payandesuno", rain >= 15 ? "check" : "dry"),
    row("benditoSea", wet ? "check" : "dry"),
    row("others", wet ? "unknown" : "dry"),
  ]
}

function tipFor({ night }: DaySummary, t: Translate): string {
  if (night.rain >= 1) return t("tips.rain")
  return night.min < LIMITS.coldNight ? t("tips.cold") : t("tips.good")
}

function dayView(days: ForecastDay[], index: number, t: Translate, f: Format): DayView {
  const current = days[index]
  const { summary, sky } = current
  const { date, day, night } = summary
  const labels = f.day(date)
  return {
    date,
    weekdayShort: labels.weekdayShort,
    number: labels.number,
    long: labels.long,
    short: labels.short,
    max: day ? `${day.max}°` : "—",
    min: `${night.min}°`,
    icon: iconFor(summary),
    summary: t(`summaries.${summaryKey(summary)}`),
    facts: dayFacts(current, t, f),
    ratings: rateView(current, t, f),
    moon: moonView(sky.moon, t),
    night: {
      text: nightText(current, t, f),
      dark: t("night.darkBar", { from: f.clock(sky.darkStart), to: f.clock(sky.darkEnd) }),
      darkBar: bar(date, sky.darkStart, sky.darkEnd),
      moon: t("night.moonBar", { hours: moonHours(sky, t, f) }),
      moonBars: sky.moon.up.map(({ from, to }) => bar(date, from, to)),
      evening: planetsText(sky.evening, t, f),
      dawn: planetsText(sky.dawn, t, f),
    },
    packing: packing(current, t, f),
    rock: rock(days, index, t, f),
    email: {
      day: day ? `${day.max} °C` : "—",
      night: `${night.min} °C`,
      moon: `${sky.moon.percent} %`,
      tip: tipFor(summary, t),
    },
  }
}

function calendar(today: string, days: ForecastDay[], t: Translate, f: Format): CalendarCell[] {
  const byDate = new Map(days.map((day) => [day.summary.date, day.summary]))
  return moonCalendar(today, 28).map((moon, index) => {
    const labels = f.day(moon.date)
    const summary = byDate.get(moon.date)
    const name = t(`moon.${moon.name}`)
    return {
      date: moon.date,
      number: index > 0 && labels.number === 1 ? `1 ${labels.month.split(" ")[0]}` : String(labels.number),
      title: labels.long,
      label: `${labels.long}, ${name}`,
      moon: moonView(moon, t),
      moonText: t(moon.percent >= 85 ? "calendar.bright" : moon.percent <= 25 ? "calendar.dark" : "calendar.medium"),
      min: summary ? `${summary.night.min}°` : null,
      rain: summary ? `${f.number(summary.night.rain)} mm` : null,
      tip: summary ? tipFor(summary, t) : t("calendar.noForecast"),
    }
  })
}

function events(today: string, t: Translate, f: Format): EventView[] {
  return skyEvents(today).map((event) => {
    const labels = f.day(event.date)
    // Meteor showers: what matters is how much the moon bothers.
    const dark = event.moonPercent <= LIMITS.darkMoon ? "dark" : "bright"
    const shower = ["etaAquariids", "perseids", "orionids", "geminids"].includes(event.kind)
    return {
      date: event.date,
      number: labels.number,
      month: labels.month,
      title: t(`events.${event.kind}.title`),
      text: shower
        ? t(`events.showers.${dark}`, { day: labels.short, percent: event.moonPercent })
        : t(`events.${event.kind}.text`, {
            day: labels.short,
            time: f.clock(event.at),
            covered: event.covered ?? 0,
            rise: event.kind.startsWith("fullMoon") ? f.clock(nightSky(event.date).moon.rise ?? event.at) : "",
          }),
    }
  })
}

/** Best day to recommend: weekend first, then the one with more activities "ideal". */
function bestDay(days: ForecastDay[]): ForecastDay {
  const score = ({ summary, sky }: ForecastDay) =>
    rateDay(summary, sky).reduce((total, { rating }) => total + (rating === "ideal" ? 2 : rating === "ok" ? 1 : 0), 0)
  const weekend = days.filter(({ summary }) => [6, 0].includes(weekday(summary.date)))
  return (weekend.length ? weekend : days).reduce((best, day) => (score(day) > score(best) ? day : best))
}

function idealNames({ summary, sky }: ForecastDay, t: Translate): string[] {
  return rateDay(summary, sky)
    .filter(({ rating }) => rating === "ideal")
    .map(({ activity }) => t(`activities.${activity}`).toLowerCase())
}

export type TeamNight = { date: string; label: string; people: number; min: string; rain: string; prepare: string }

/** Nights with bookings (only how many people, never who) and what to get ready. */
export function teamNights(
  days: ForecastDay[],
  bookings: { date: string; booked: number }[],
  t: Translate,
  f: Format,
): TeamNight[] {
  const people = new Map(bookings.map(({ date, booked }) => [date, booked]))
  return days.flatMap(({ summary, sky }) => {
    const booked = people.get(summary.date) ?? 0
    if (booked <= 0) return []
    const { night, date } = summary
    const key =
      night.rain >= LIMITS.campOk ? "rain" : night.min < 8 ? "cold" : sky.moon.percent >= 95 ? "fullMoon"
        : (night.clouds ?? 100) <= LIMITS.cloudy ? "campfire" : "normal"
    const labels = f.day(date)
    return [{
      date,
      label: `${labels.weekdayShort} ${labels.number}`,
      people: booked,
      min: `${night.min} °C`,
      rain: `${f.number(night.rain)} mm`,
      prepare: t(`team.prepare.${key}`, { moon: moonHours(sky, t, f) }),
    }]
  })
}

export type NightCheck = { date: string; label: string; result: "hit" | "miss" | "pending" }

/** Did it rain as the forecast said? "pending" = one of the two answers is missing. */
export function checkNights(records: NightRecord[], f: Format): NightCheck[] {
  return records.map(({ date, forecast, observed }) => {
    const { weekdayShort, number } = f.day(date)
    const rained = observed?.includes("rain") ? true : observed?.includes("dry") ? false : null
    const result = !forecast || rained === null
      ? "pending"
      : forecast.rain >= LIMITS.campOk === rained ? "hit" : "miss"
    return { date, label: `${weekdayShort} ${number}`, result }
  })
}

export type WeatherView = {
  headline: string
  days: DayView[]
  activities: { key: Activity; name: string }[]
  ratingLabels: Record<Rating, string>
  /** Position of the day shown first. */
  firstDay: number
  calendar: CalendarCell[]
  /** Empty cells before the first date (weeks start on Monday). */
  calendarOffset: number
  events: EventView[]
  /** Cards of the home page: next Friday, Saturday and Sunday. */
  weekend: { date: string; name: string; icon: WeatherIconName; max: string; min: string; best: string }[]
}

export function buildWeatherView(
  days: ForecastDay[],
  today: string,
  t: Translate,
  locale: string,
): WeatherView {
  const f = createFormat(locale)
  const best = bestDay(days)
  const names = idealNames(best, t)
  return {
    headline: t(names.length ? "headline.good" : "headline.mixed", {
      day: f.day(best.summary.date).short,
      activities: f.list(names),
    }),
    days: days.map((_, index) => dayView(days, index, t, f)),
    activities: ACTIVITIES.map((key) => ({ key, name: t(`activities.${key}`) })),
    ratingLabels: { ideal: t("ratings.ideal"), ok: t("ratings.ok"), poor: t("ratings.poor") },
    firstDay: Math.max(0, days.indexOf(best)),
    calendar: calendar(today, days, t, f),
    calendarOffset: (weekday(today) + 6) % 7,
    events: events(today, t, f),
    weekend: days
      .filter(({ summary }) => isLongWeekend(summary.date))
      .slice(0, 3)
      .map((day) => {
        const { summary } = day
        const ideal = idealNames(day, t)
        return {
          date: summary.date,
          name: f.capital(f.day(summary.date).short),
          icon: iconFor(summary),
          max: summary.day ? `${summary.day.max}°` : "—",
          min: `${summary.night.min}°`,
          best: ideal.length ? f.capital(f.list(ideal)) : t("homeBand.check"),
        }
      }),
  }
}
