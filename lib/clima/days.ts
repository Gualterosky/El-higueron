import { toBogotaDate } from "@/lib/date"
import type { DaySummary, Forecast, ForecastPoint } from "./types"

/** Pure: forecast steps → one summary per calendar day in Colombia (always UTC-5). */

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
/** Fewer hours than this are not enough to talk about a night. */
const MIN_NIGHT_HOURS = 6

const localHour = (time: number) => new Date(time - 5 * HOUR_MS).getUTCHours()
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const oneDecimal = (value: number) => Math.round(value * 10) / 10

function average(values: (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null)
  return known.length ? Math.round(sum(known) / known.length) : null
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

type Bucket = { day: ForecastPoint[]; night: ForecastPoint[] }

function summarize(date: string, { day, night }: Bucket): DaySummary {
  // What people look at when it gets dark: 7 to 10 p.m. Later nights, if that is over.
  const evening = night.filter((point) => {
    const hour = localHour(Date.parse(point.time))
    return hour >= 19 && hour <= 22
  })
  return {
    date,
    day: day.length
      ? {
          max: Math.round(Math.max(...day.map((point) => point.max ?? point.temp))),
          rain: oneDecimal(sum(day.map((point) => point.rain))),
          wind: Math.round(Math.max(...day.map((point) => point.wind))),
          clouds: average(day.map((point) => point.clouds)),
        }
      : null,
    night: {
      min: Math.round(Math.min(...night.map((point) => point.min ?? point.temp))),
      rain: oneDecimal(sum(night.map((point) => point.rain))),
      clouds: average((evening.length ? evening : night).map((point) => point.clouds)),
    },
  }
}

/** Only what is still ahead of `now`, so a copy saved hours ago never shows the past. */
export function summarizeDays(forecast: Forecast, now: Date = new Date()): DaySummary[] {
  const buckets = new Map<string, Bucket>()
  for (const point of forecast.points) {
    const start = Date.parse(point.time)
    if (start + point.hours * HOUR_MS <= now.getTime()) continue
    const hour = localHour(start)
    // After midnight it is still the night of the day before.
    const date = toBogotaDate(new Date(hour < 6 ? start - DAY_MS : start))
    const bucket = buckets.get(date) ?? { day: [], night: [] }
    bucket[hour >= 6 && hour < 18 ? "day" : "night"].push(point)
    buckets.set(date, bucket)
  }
  return [...buckets]
    .filter(([, { night }]) => sum(night.map((point) => point.hours)) >= MIN_NIGHT_HOURS)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, bucket]) => summarize(date, bucket))
}
