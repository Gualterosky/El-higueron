import { fetchMetForecast } from "./met"
import type { CacheStore } from "./store"
import type { Forecast } from "./types"

/**
 * The forecast on demand (section 44.2). Nothing runs on a clock: MET Norway is asked only when
 * somebody opens a page and the saved copy is more than three hours old. If nobody comes, there
 * is no query. Pure of Next.js, so the tests can drive the time.
 */

export const FORECAST_KEY = "forecast"

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
/** The saved copy is good for this long, or until the `Expires` of MET if that is later. */
export const FRESH_MS = 3 * HOUR_MS
/** Up to this age it is shown at once and renewed behind; older than this, the visit waits. */
export const SHOWABLE_MS = 12 * HOUR_MS
/** Only one visit asks MET; the others see the saved copy. */
const LOCK_SECONDS = 30
/** After a failure, nobody asks again for five minutes. */
const FAILURE_HOLD_SECONDS = 300

export type ForecastState = {
  forecast: Forecast
  /** When MET was last asked about it. */
  checkedAt: Date
  /** fresh: up to date. refreshing: a newer one is being fetched. old: MET did not answer. */
  status: "fresh" | "refreshing" | "old"
}

export type RefreshDeps = {
  store: CacheStore
  /** Runs after the page is sent (`after` of Next.js). */
  later: (task: () => Promise<unknown>) => void
  fetchForecast?: typeof fetchMetForecast
  now?: () => number
  wait?: (ms: number) => Promise<void>
  /** Called with each new forecast. */
  onNew?: (forecast: Forecast) => Promise<void>
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function readState(store: CacheStore) {
  const entry = await store.read(FORECAST_KEY)
  if (!entry?.checkedAt) return null
  return { forecast: entry.data as Forecast, checkedAt: entry.checkedAt, expiresAt: entry.expiresAt, lastModified: entry.lastModified }
}

/** Asks MET once. "busy" = another visit is on it, or it failed less than five minutes ago. */
export async function refreshForecast({
  store,
  fetchForecast = fetchMetForecast,
  now = Date.now,
  onNew,
}: RefreshDeps): Promise<"renewed" | "busy" | "failed"> {
  if (!(await store.claim(FORECAST_KEY, LOCK_SECONDS))) return "busy"
  try {
    const saved = await store.read(FORECAST_KEY)
    const answer = await fetchForecast(saved?.lastModified ?? null)
    const expiresAt = new Date(Math.max(now() + FRESH_MS, answer.expires?.getTime() ?? 0))
    if (!answer.forecast) {
      await store.extend(FORECAST_KEY, expiresAt)
      return "renewed"
    }
    await store.save(FORECAST_KEY, {
      data: answer.forecast,
      version: answer.forecast.updatedAt,
      lastModified: answer.lastModified,
      expiresAt,
    })
    await onNew?.(answer.forecast)
    return "renewed"
  } catch (error) {
    console.warn("[clima] the forecast could not be renewed:", error instanceof Error ? error.message : error)
    await store.hold(FORECAST_KEY, FAILURE_HOLD_SECONDS)
    return "failed"
  }
}

/** The forecast for this visit, or null when there is none saved and MET does not answer. */
export async function loadForecast(deps: RefreshDeps): Promise<ForecastState | null> {
  const { store, later, now = Date.now, wait = sleep } = deps
  const saved = await readState(store)
  if (saved?.expiresAt && saved.expiresAt.getTime() > now()) {
    return { forecast: saved.forecast, checkedAt: saved.checkedAt, status: "fresh" }
  }
  if (saved && now() - saved.checkedAt.getTime() < SHOWABLE_MS) {
    later(() => refreshForecast(deps))
    return { forecast: saved.forecast, checkedAt: saved.checkedAt, status: "refreshing" }
  }

  const result = await refreshForecast(deps)
  // Another visit has the lock: give it a moment before settling for the old copy.
  const attempts = result === "busy" ? (saved ? 2 : 6) : 0
  for (let attempt = 0; attempt < attempts; attempt++) {
    const current = await readState(store)
    if (current?.expiresAt && current.expiresAt.getTime() > now()) break
    await wait(700)
  }
  const current = await readState(store)
  if (!current) return null
  const fresh = Boolean(current.expiresAt && current.expiresAt.getTime() > now())
  return { forecast: current.forecast, checkedAt: current.checkedAt, status: fresh ? "fresh" : "old" }
}
