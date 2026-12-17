import { and, eq, gte, like, lt, sql } from "drizzle-orm"
import { db as appDb } from "@/lib/db"
import { weatherCache, weatherNight } from "@/lib/db/schema"
import { addDays } from "./days"
import type { NightRecord, Observation, SavedNight } from "./types"

/**
 * Where the forecast and the shared AI texts are kept (tables of migration 0056). Not a Server
 * Action and no `server-only`: the tests use it with a Postgres in memory.
 */

export type CacheEntry = {
  data: unknown
  version: string | null
  lastModified: string | null
  checkedAt: Date | null
  expiresAt: Date | null
}

export type CacheStore = {
  read(key: string): Promise<CacheEntry | null>
  /** True for one caller only, and never while the saved copy is still valid. */
  claim(key: string, seconds: number): Promise<boolean>
  save(key: string, entry: { data: unknown; version: string | null; lastModified: string | null; expiresAt: Date }): Promise<void>
  /** The same forecast is still valid: only the time changes. */
  extend(key: string, expiresAt: Date): Promise<void>
  /** Nobody asks again before that time (the API is failing). */
  hold(key: string, seconds: number): Promise<void>
}

type Db = Pick<typeof appDb, "select" | "insert" | "update" | "delete">

const inSeconds = (seconds: number) => sql`now() + ${seconds}::int * interval '1 second'`

export function databaseStore(db: Db = appDb): CacheStore {
  return {
    async read(key) {
      const [row] = await db.select().from(weatherCache).where(eq(weatherCache.key, key)).limit(1)
      return row && row.data !== null ? row : null
    },
    async claim(key, seconds) {
      const rows = await db
        .insert(weatherCache)
        .values({ key, lockedUntil: inSeconds(seconds) })
        .onConflictDoUpdate({
          target: weatherCache.key,
          set: { lockedUntil: inSeconds(seconds) },
          setWhere: sql`(${weatherCache.lockedUntil} IS NULL OR ${weatherCache.lockedUntil} < now())
            AND (${weatherCache.expiresAt} IS NULL OR ${weatherCache.expiresAt} < now())`,
        })
        .returning({ key: weatherCache.key })
      return rows.length > 0
    },
    async save(key, { data, version, lastModified, expiresAt }) {
      const values = { data, version, lastModified, expiresAt, checkedAt: sql`now()`, lockedUntil: null }
      await db.insert(weatherCache).values({ key, ...values }).onConflictDoUpdate({ target: weatherCache.key, set: values })
      // Old AI texts: nobody asks for them once their forecast is gone.
      if (key.startsWith("ai:")) {
        await db
          .delete(weatherCache)
          .where(and(like(weatherCache.key, "ai:%"), lt(weatherCache.expiresAt, sql`now() - interval '7 days'`)))
      }
    },
    async extend(key, expiresAt) {
      await db
        .update(weatherCache)
        .set({ expiresAt, checkedAt: sql`now()`, lockedUntil: null })
        .where(eq(weatherCache.key, key))
    },
    async hold(key, seconds) {
      await db.update(weatherCache).set({ lockedUntil: inSeconds(seconds) }).where(eq(weatherCache.key, key))
    },
  }
}

/** Same rules inside one server: used while migration 0056 is pending, and lost on a restart. */
export function memoryStore(now: () => number = Date.now): CacheStore {
  const rows = new Map<string, CacheEntry & { lockedUntil: number }>()
  const empty = { data: null, version: null, lastModified: null, checkedAt: null, expiresAt: null, lockedUntil: 0 }
  return {
    async read(key) {
      const row = rows.get(key)
      return row && row.data !== null ? row : null
    },
    async claim(key, seconds) {
      const row = rows.get(key) ?? { ...empty }
      if (row.lockedUntil > now() || (row.expiresAt && row.expiresAt.getTime() >= now())) return false
      rows.set(key, { ...row, lockedUntil: now() + seconds * 1000 })
      return true
    },
    async save(key, entry) {
      // An AI text with a new version replaces the old one, so this stays small.
      rows.set(key, { ...entry, checkedAt: new Date(now()), lockedUntil: 0 })
    },
    async extend(key, expiresAt) {
      const row = rows.get(key)
      if (row) rows.set(key, { ...row, expiresAt, checkedAt: new Date(now()), lockedUntil: 0 })
    },
    async hold(key, seconds) {
      const row = rows.get(key) ?? { ...empty }
      rows.set(key, { ...row, lockedUntil: now() + seconds * 1000 })
    },
  }
}

// ── What the forecast said and what happened ─────────────────────────────────

/** Keeps what the forecast says today about tonight. Later forecasts of the same day replace it. */
export async function saveNightForecast(date: string, forecast: SavedNight, db: Db = appDb): Promise<void> {
  await db
    .insert(weatherNight)
    .values({ date, forecast })
    .onConflictDoUpdate({ target: weatherNight.date, set: { forecast, updatedAt: sql`now()` } })
}

export async function saveObservation(date: string, observed: Observation[], db: Db = appDb): Promise<void> {
  await db
    .insert(weatherNight)
    .values({ date, observed })
    .onConflictDoUpdate({ target: weatherNight.date, set: { observed, updatedAt: sql`now()` } })
}

/** The last `days` nights before today, the oldest first. */
export async function listNights(today: string, days: number, db: Db = appDb): Promise<NightRecord[]> {
  const rows = await db
    .select({ date: weatherNight.date, forecast: weatherNight.forecast, observed: weatherNight.observed })
    .from(weatherNight)
    .where(and(gte(weatherNight.date, addDays(today, -days)), lt(weatherNight.date, today)))
    .orderBy(weatherNight.date)
  return rows as NightRecord[]
}
