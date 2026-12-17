import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, describe, it } from "node:test"
import { summarizeDays } from "@/lib/clima/days"
import { fetchMetForecast, parseForecast, type MetAnswer } from "@/lib/clima/met"
import { FORECAST_KEY, loadForecast, refreshForecast, type RefreshDeps } from "@/lib/clima/refresh"
import { databaseStore, listNights, memoryStore, saveNightForecast, saveObservation } from "@/lib/clima/store"
import { sharedText } from "@/lib/clima/ai/shared"
import { createTestDb } from "../helpers/test-db"
import { makeForecast } from "./helpers"

const HOUR = 3_600_000

/** A world with its own clock and a MET Norway that answers what the test says. */
function makeWorld(answer: () => MetAnswer | Promise<MetAnswer>) {
  const world = { time: Date.parse("2026-12-16T12:00:00Z"), calls: 0, pending: [] as (() => Promise<unknown>)[] }
  const deps: RefreshDeps = {
    store: memoryStore(() => world.time),
    now: () => world.time,
    wait: async () => {},
    later: (task) => world.pending.push(task),
    fetchForecast: async () => {
      world.calls += 1
      return answer()
    },
  }
  const runPending = async () => {
    for (const task of world.pending.splice(0)) await task()
  }
  return { world, deps, runPending }
}

const good = (updatedAt: string): MetAnswer => ({
  forecast: makeForecast("2026-12-16", [{}], updatedAt),
  expires: null,
  lastModified: "Wed, 16 Dec 2026 10:00:00 GMT",
})

describe("forecast on demand", () => {
  it("asks once, and not again during three hours", async () => {
    const { world, deps } = makeWorld(() => good("v1"))
    assert.equal((await loadForecast(deps))?.status, "fresh")
    world.time += 2.9 * HOUR
    assert.equal((await loadForecast(deps))?.status, "fresh")
    assert.equal(world.calls, 1)
  })

  it("shows the saved copy at once and renews it behind", async () => {
    let version = "v1"
    const { world, deps, runPending } = makeWorld(() => good(version))
    await loadForecast(deps)
    version = "v2"
    world.time += 4 * HOUR
    const state = await loadForecast(deps)
    assert.equal(state?.status, "refreshing")
    assert.equal(state?.forecast.updatedAt, "v1")
    assert.equal(world.calls, 1)
    await runPending()
    assert.equal((await loadForecast(deps))?.forecast.updatedAt, "v2")
    assert.equal(world.calls, 2)
  })

  it("ten visits at the same time make one query", async () => {
    const { world, deps, runPending } = makeWorld(() => good("v1"))
    await loadForecast(deps)
    world.time += 4 * HOUR
    await Promise.all(Array.from({ length: 10 }, () => loadForecast(deps)))
    await runPending()
    assert.equal(world.calls, 2)
  })

  it("waits for a new one when the copy is too old to show", async () => {
    let version = "v1"
    const { world, deps } = makeWorld(() => good(version))
    await loadForecast(deps)
    version = "v2"
    world.time += 13 * HOUR
    const state = await loadForecast(deps)
    assert.equal(state?.forecast.updatedAt, "v2")
    assert.equal(state?.status, "fresh")
  })

  it("keeps the last copy when MET fails, and does not insist for five minutes", async () => {
    let broken = false
    const { world, deps } = makeWorld(() => {
      if (broken) throw new Error("down")
      return good("v1")
    })
    await loadForecast(deps)
    broken = true
    world.time += 13 * HOUR
    const state = await loadForecast(deps)
    assert.equal(state?.status, "old")
    assert.equal(state?.forecast.updatedAt, "v1")
    await loadForecast(deps)
    assert.equal(world.calls, 2)
    world.time += 6 * 60_000
    await loadForecast(deps)
    assert.equal(world.calls, 3)
  })

  it("has nothing to show when the first query of all fails", async () => {
    const { deps } = makeWorld(() => {
      throw new Error("down")
    })
    assert.equal(await loadForecast(deps), null)
  })

  it("a forecast without changes only gets a new date", async () => {
    let answer = good("v1")
    const { world, deps } = makeWorld(() => answer)
    await loadForecast(deps)
    answer = { forecast: null, expires: null, lastModified: null }
    world.time += 13 * HOUR
    const state = await loadForecast(deps)
    assert.equal(state?.status, "fresh")
    assert.equal(state?.forecast.updatedAt, "v1")
    assert.equal(state?.checkedAt.getTime(), world.time)
  })

  it("respects an Expires later than three hours", async () => {
    const { world, deps } = makeWorld(() => ({ ...good("v1"), expires: new Date(Date.parse("2026-12-16T17:00:00Z")) }))
    await loadForecast(deps)
    world.time += 4 * HOUR
    assert.equal((await loadForecast(deps))?.status, "fresh")
  })
})

describe("MET Norway", () => {
  const instant = (details: object) => ({ instant: { details: { air_temperature: 12, ...details } } })
  const raw = {
    properties: {
      meta: { updated_at: "2026-12-16T10:00:00Z" },
      timeseries: [
        { time: "2026-12-16T11:00:00Z", data: { ...instant({ wind_speed: 5, cloud_area_fraction: 40 }), next_1_hours: { details: { precipitation_amount: 0.4 } } } },
        { time: "2026-12-16T12:00:00Z", data: { ...instant({}), next_6_hours: { details: { precipitation_amount: 3, air_temperature_min: 9, air_temperature_max: 17 } } } },
        { time: "2026-12-16T18:00:00Z", data: instant({}) },
      ],
    },
  }

  it("keeps the steps with a period and turns the wind into km/h", () => {
    const { points } = parseForecast(raw)
    assert.equal(points.length, 2)
    assert.deepEqual([points[0].hours, points[0].wind, points[0].clouds], [1, 18, 40])
    assert.deepEqual([points[1].hours, points[1].min, points[1].max], [6, 9, 17])
  })

  it("refuses an answer with another shape", () => {
    assert.throws(() => parseForecast({ error: "nope" }))
  })

  it("says who asks, and understands 'no changes' and errors", async () => {
    let sent: Headers | undefined
    const reply = (status: number) => (async (_: unknown, init?: RequestInit) => {
      sent = new Headers(init?.headers)
      return new Response(status === 200 ? JSON.stringify(raw) : null, { status, headers: { expires: "Wed, 16 Dec 2026 13:00:00 GMT" } })
    }) as typeof fetch
    assert.equal((await fetchMetForecast("yesterday", reply(304))).forecast, null)
    assert.equal(sent?.get("if-modified-since"), "yesterday")
    assert.ok(sent?.get("user-agent"))
    assert.ok((await fetchMetForecast(null, reply(200))).forecast)
    await assert.rejects(fetchMetForecast(null, reply(503)), /503/)
  })
})

describe("days in Colombia", () => {
  const forecast = makeForecast("2026-12-16", [{ day: { rain: 4 }, night: { rain: 1, min: 8 } }, { day: { rain: 0 } }])

  it("the small hours belong to the night before", () => {
    const [first, second] = summarizeDays(forecast, new Date("2026-12-16T10:00:00Z"))
    assert.equal(first.date, "2026-12-16")
    assert.equal(first.day?.rain, 4)
    assert.deepEqual(first.night, { min: 8, rain: 1, clouds: 30 })
    assert.equal(second.day?.rain, 0)
  })

  it("leaves out the hours that are over", () => {
    const [first] = summarizeDays(forecast, new Date("2026-12-17T00:00:00Z"))
    assert.equal(first.date, "2026-12-16")
    assert.equal(first.day, null)
    assert.equal(summarizeDays(forecast, new Date("2026-12-17T12:00:00Z"))[0].date, "2026-12-17")
  })
})

describe("tables of migration 0056", () => {
  let test: Awaited<ReturnType<typeof createTestDb>>
  before(async () => {
    test = await createTestDb()
  })
  after(() => test.close())

  it("one claim at a time, and none while the copy is valid", async () => {
    const store = databaseStore(test.db as never)
    assert.equal(await store.read(FORECAST_KEY), null)
    assert.deepEqual([await store.claim(FORECAST_KEY, 30), await store.claim(FORECAST_KEY, 30)], [true, false])
    await store.save(FORECAST_KEY, { data: { a: 1 }, version: "v1", lastModified: null, expiresAt: new Date(Date.now() + HOUR) })
    assert.equal(await store.claim(FORECAST_KEY, 30), false)
    assert.deepEqual((await store.read(FORECAST_KEY))?.data, { a: 1 })
    await store.extend(FORECAST_KEY, new Date(Date.now() - HOUR))
    assert.equal(await store.claim(FORECAST_KEY, 30), true)
    await store.hold(FORECAST_KEY, 300)
    assert.equal(await store.claim(FORECAST_KEY, 30), false)
  })

  it("the whole cycle works over the database", async () => {
    const store = databaseStore(test.db as never)
    await test.client.exec("delete from weather_cache")
    const deps: RefreshDeps = { store, later: () => {}, fetchForecast: async () => good("v1") }
    assert.equal(await refreshForecast(deps), "renewed")
    assert.equal(await refreshForecast(deps), "busy")
    assert.equal((await loadForecast(deps))?.status, "fresh")
  })

  it("keeps the forecast and the observation of a night side by side", async () => {
    const db = test.db as never
    await saveNightForecast("2026-12-15", { rain: 2, clouds: 80, min: 8 }, db)
    await saveObservation("2026-12-15", ["rain"], db)
    await saveObservation("2026-12-14", ["dry", "stars"], db)
    await saveNightForecast("2026-12-16", { rain: 0, clouds: 10, min: 8 }, db)
    assert.deepEqual(await listNights("2026-12-16", 10, db), [
      { date: "2026-12-14", forecast: null, observed: ["dry", "stars"] },
      { date: "2026-12-15", forecast: { rain: 2, clouds: 80, min: 8 }, observed: ["rain"] },
    ])
  })
})

describe("shared texts", () => {
  it("are written once per forecast", async () => {
    const store = memoryStore()
    let written = 0
    const ask = (version: string, renew = false) =>
      sharedText(store, { key: "x", version, hours: 24, renew, isValid: (data): data is string => typeof data === "string" }, async () => {
        written += 1
        return `text ${written}`
      })
    assert.deepEqual(await ask("v1"), { data: "text 1", reused: false })
    assert.deepEqual(await ask("v1"), { data: "text 1", reused: true })
    assert.equal((await ask("v2")).data, "text 2")
    assert.equal((await ask("v2", true)).data, "text 3")
    assert.equal(written, 3)
  })
})
