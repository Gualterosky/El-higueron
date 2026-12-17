import "server-only"
import { cache } from "react"
import { after } from "next/server"
import { bogotaToday } from "@/lib/date"
import { summarizeDays } from "./days"
import { FORECAST_KEY, loadForecast, type ForecastState } from "./refresh"
import { databaseStore, memoryStore, saveNightForecast, type CacheStore } from "./store"
import type { Forecast } from "./types"

/** Next.js side of the forecast: which store to use and what runs after the page is sent. */

const globalForWeather = globalThis as unknown as { weatherMemory: CacheStore | undefined }

/**
 * The database; or, while migration 0056 is not applied, the memory of this server. The pages
 * work the same, but each server then has its own copy and loses it when it restarts.
 */
export const getWeatherStore = cache(async (): Promise<{ store: CacheStore; persisted: boolean }> => {
  const store = databaseStore()
  try {
    await store.read(FORECAST_KEY)
    return { store, persisted: true }
  } catch (error) {
    const reason = error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : error
    console.warn("[clima] table weather_cache is not available (run pnpm db:migrate, 0056):", reason)
    globalForWeather.weatherMemory ??= memoryStore()
    return { store: globalForWeather.weatherMemory, persisted: false }
  }
})

/** Tonight's forecast stays saved, to compare it with what the team sees tomorrow. */
async function keepTonight(forecast: Forecast): Promise<void> {
  const today = bogotaToday()
  const tonight = summarizeDays(forecast).find((day) => day.date === today)?.night
  if (!tonight) return
  try {
    await saveNightForecast(today, tonight)
  } catch (error) {
    console.warn("[clima] tonight's forecast was not saved:", error instanceof Error ? error.message : error)
  }
}

/** One per request, however many parts of the page need it. */
export const getForecast = cache(async (): Promise<(ForecastState & { persisted: boolean }) | null> => {
  const { store, persisted } = await getWeatherStore()
  const state = await loadForecast({
    store,
    later: (task) => after(task),
    onNew: persisted ? keepTonight : undefined,
  })
  return state && { ...state, persisted }
})
