import "server-only"
import { getTranslations } from "next-intl/server"
import { bogotaToday } from "@/lib/date"
import { getSiteSettings } from "@/lib/site-settings"
import type { AiContext } from "./ai/prompts"
import { createFormat, tidyTexts, type Format, type Translate } from "./format"
import { getForecast } from "./forecast"
import type { ForecastState } from "./refresh"
import { forecastDays, type ForecastDay } from "./view"

export type WeatherContext = {
  locale: "es" | "en"
  today: string
  state: ForecastState & { persisted: boolean }
  days: ForecastDay[]
  t: Translate
  f: Format
}

/** What the two Beta pages and their actions share. null = there is no forecast at all. */
export async function getWeatherContext(requested: string): Promise<WeatherContext | null> {
  const locale = requested === "en" ? "en" : "es"
  const [state, t] = await Promise.all([getForecast(), getTranslations({ locale, namespace: "Panel.beta" })])
  if (!state) return null
  const days = forecastDays(state.forecast)
  if (!days.length) return null
  return { locale, today: bogotaToday(), state, days, t: tidyTexts(t as unknown as Translate), f: createFormat(locale) }
}

export async function getAiContext(context: WeatherContext): Promise<AiContext> {
  const { prices, openingHours } = await getSiteSettings()
  return { locale: context.locale, today: context.today, days: context.days, prices, hours: openingHours, t: context.t }
}
