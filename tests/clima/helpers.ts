import { createTranslator } from "next-intl"
import en from "@/messages/en.json"
import es from "@/messages/es.json"
import { tidyTexts, type Translate } from "@/lib/clima/format"
import type { Forecast, ForecastPoint } from "@/lib/clima/types"

/** The real messages. A key that does not exist fails the test instead of printing its name. */
export function translator(locale: "es" | "en"): Translate {
  return tidyTexts(createTranslator({
    locale,
    messages: locale === "en" ? en : es,
    namespace: "Panel.beta",
    onError: (error) => {
      throw error
    },
  }) as unknown as Translate)
}

type Weather = { rain?: number; clouds?: number; temp?: number; min?: number }

/** Days of 6-hour steps starting at 6 a.m. in Colombia: morning, afternoon, evening, small hours. */
export function makeForecast(from: string, days: { day?: Weather; night?: Weather }[], updatedAt = `${from}T10:00:00Z`): Forecast {
  const start = Date.parse(`${from}T11:00:00Z`)
  const points = days.flatMap(({ day = {}, night = {} }, index) =>
    [day, day, night, night].map((weather, step): ForecastPoint => ({
      time: new Date(start + index * 86_400_000 + step * 6 * 3_600_000).toISOString(),
      hours: 6,
      temp: weather.temp ?? (step < 2 ? 16 : 10),
      min: weather.min ?? (step < 2 ? 11 : 9),
      max: weather.temp ?? (step < 2 ? 16 : 11),
      rain: (weather.rain ?? 0) / 2,
      clouds: weather.clouds ?? 30,
      wind: 12,
    })),
  )
  return { updatedAt, points }
}
