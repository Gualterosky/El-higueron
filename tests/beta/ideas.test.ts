import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { LINE_VALUES, canMark, litRoutes, logStats, wallLines } from "@/lib/beta/libreta"
import { MAX_PROGRESS, clampProgress, pointAtProgress, visibleTips } from "@/lib/beta/line-position"
import { bringList, calcPlan, normalizePlan, type PlanPrices } from "@/lib/beta/plan"
import { generatePassCode, normalizePassCode, normalizePhone, normalizeTrip, passTotal } from "@/lib/beta/pass"
import { canMoveVoucher, generateVoucherCode, normalizeCode, normalizeVoucher, voucherAmount } from "@/lib/beta/voucher"
import { dayLabel, weekdayKey } from "@/lib/beta/dates"
import { MURO_ROUTES } from "@/lib/muro/routes"
import { TOPO_PATHS } from "@/lib/muro/topo"

/** Beta ideas of the panel (system_architecture.md, section 45): the pure rules. */

describe("libreta de escalada", () => {
  const lines = wallLines()

  it("has one line per route and two for the routes with two grades", () => {
    const expected = MURO_ROUTES.reduce((sum, route) => sum + (route.subLevels?.length ?? 1), 0)
    assert.equal(lines.length, expected)
    assert.deepEqual(lines.map(({ value }) => value), [...LINE_VALUES])
    assert.ok(lines.some(({ value }) => value === "MBS14-5.9") && lines.some(({ value }) => value === "MBS14-5.11b"))
  })

  it("splits the height of a route with two lines: the short one first", () => {
    assert.deepEqual(lines.filter(({ baseId }) => baseId === "MBS14").map(({ meters }) => meters), [8, 16])
    assert.deepEqual(lines.filter(({ baseId }) => baseId === "MBS15").map(({ meters }) => meters), [8, 14])
    assert.equal(lines.find(({ value }) => value === "MBS01")?.meters, 12)
  })

  it("does not let a route that is still a project be marked as done", () => {
    assert.equal(canMark("MBS03", "done"), false)
    assert.equal(canMark("MBS03", "project"), true)
    assert.equal(canMark("MBS01", "done"), true)
    assert.equal(canMark("MBS99", "project"), false)
  })

  it("adds meters, finds the hardest grade and ignores what is not on the wall", () => {
    const stats = logStats([
      { routeId: "MBS01", status: "done" }, // 5.10c, 12 m
      { routeId: "MBS02", status: "done" }, // 5.12b, 18 m
      { routeId: "MBS03", status: "done" }, // project: never counts
      { routeId: "MBS99", status: "done" }, // not on the wall
      { routeId: "MBS04", status: "project" },
    ])
    assert.equal(stats.done, 2)
    assert.equal(stats.meters, 30)
    assert.equal(stats.hardest, "5.12b")
    assert.equal(stats.projects, 1)
    const earned = (id: string) => stats.stamps.find((stamp) => stamp.id === id)?.earned
    assert.equal(earned("first"), true)
    assert.equal(earned("hard"), true)
    assert.equal(earned("five"), false)
  })

  it("earns the stamp of both lines only with the two lines of one route", () => {
    const one = logStats([{ routeId: "MBS14-5.9", status: "done" }])
    assert.equal(one.stamps.find(({ id }) => id === "twoLines")?.earned, false)
    const both = logStats([{ routeId: "MBS14-5.9", status: "done" }, { routeId: "MBS14-5.11b", status: "done" }])
    assert.equal(both.stamps.find(({ id }) => id === "twoLines")?.earned, true)
  })

  it("lights up a route once, even if both of its lines are marked", () => {
    const lit = litRoutes([{ routeId: "MBS14-5.9", status: "done" }, { routeId: "MBS14-5.11b", status: "project" }, { routeId: "MBS01", status: "done" }])
    assert.deepEqual(lit.map(({ id }) => id), ["MBS01", "MBS14"])
  })
})

describe("beta sobre la línea", () => {
  it("puts the ends of the progress on the ends of the traced line", () => {
    for (const id of Object.keys(TOPO_PATHS)) {
      const points = TOPO_PATHS[id]
      assert.deepEqual(pointAtProgress(id, 0), points[0])
      assert.deepEqual(pointAtProgress(id, MAX_PROGRESS), points.at(-1))
    }
  })

  it("moves up along the line and never leaves the photo", () => {
    const ys = [0, 25, 50, 75, 100].map((progress) => pointAtProgress("MBS07", progress)?.[1] ?? NaN)
    assert.deepEqual([...ys].sort((a, b) => b - a), ys)
    for (const id of Object.keys(TOPO_PATHS)) {
      const [x, y] = pointAtProgress(id, 50) ?? [NaN, NaN]
      assert.ok(x > 0 && x < 712 && y > 0 && y < 904, id)
    }
    assert.equal(pointAtProgress("MBS99", 50), null)
  })

  it("clamps what comes from the browser", () => {
    assert.equal(clampProgress(-20), 0)
    assert.equal(clampProgress(180), 100)
    assert.equal(clampProgress(Number.NaN), 0)
    assert.equal(clampProgress(33.6), 34)
  })

  it("keeps only the safety tips in on-sight mode", () => {
    const tips = [{ kind: "tip" as const }, { kind: "safety" as const }]
    assert.deepEqual(visibleTips(tips, true), [{ kind: "safety" }])
    assert.equal(visibleTips(tips, false).length, 2)
  })
})

describe("arma tu plan", () => {
  const prices: PlanPrices = { climbing: 8000, camping: 16000, parkingCar: 5000, parkingMotorcycle: 2000, tentPerNight: 30000 }

  it("charges a day of climbing per person, with parking once", () => {
    const result = calcPlan({ people: 3, nights: 0, tents: 2, cars: 1, motorcycles: 1 }, prices)
    assert.equal(result.entry, 24000)
    assert.equal(result.tents, 0)
    assert.equal(result.parking, 7000)
    assert.equal(result.total, 31000)
    assert.equal(result.perPerson, 10334)
  })

  it("charges camping per person and night, and the tents per night", () => {
    const result = calcPlan({ people: 4, nights: 2, tents: 2, cars: 0, motorcycles: 0 }, prices)
    assert.equal(result.entry, 128000)
    assert.equal(result.tents, 120000)
    assert.equal(result.total, 248000)
    assert.equal(result.perPerson, 62000)
  })

  it("leaves the tents out of the total when the inventory has no price", () => {
    const result = calcPlan({ people: 2, nights: 1, tents: 1, cars: 0, motorcycles: 0 }, { ...prices, tentPerNight: null })
    assert.equal(result.tents, null)
    assert.equal(result.tentPriceMissing, true)
    assert.equal(result.total, 32000)
  })

  it("keeps wrong numbers inside what the site accepts", () => {
    const plan = normalizePlan({ people: 0, nights: 999, tents: 99, cars: -3, motorcycles: Number.NaN })
    assert.deepEqual(plan, { people: 1, nights: 30, tents: 1, cars: 0, motorcycles: 0 })
    assert.equal(calcPlan({ people: 0, nights: 0, tents: 0, cars: 0, motorcycles: 0 }, prices).perPerson, 8000)
  })

  it("asks for a tent only when camping without one", () => {
    assert.ok(!bringList({ people: 2, nights: 0, tents: 0, cars: 0, motorcycles: 0 }).includes("tent"))
    assert.ok(bringList({ people: 2, nights: 1, tents: 0, cars: 0, motorcycles: 0 }).includes("tent"))
    assert.ok(!bringList({ people: 2, nights: 1, tents: 1, cars: 0, motorcycles: 0 }).includes("tent"))
  })
})

describe("bono de regalo", () => {
  it("makes codes that can be read aloud and that survive being retyped", () => {
    const seen = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const code = generateVoucherCode()
      assert.match(code, /^HIG-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/)
      assert.equal(normalizeCode(code.toLowerCase().replace(/-/g, " ")), code)
      seen.add(code)
    }
    assert.ok(seen.size > 190)
    assert.equal(normalizeCode("HIG-1234"), null)
    assert.equal(normalizeCode("otro codigo"), null)
  })

  it("fixes the amount with the prices of the moment", () => {
    const prices = { climbing: 8000, camping: 16000, parkingCar: 5000, parkingMotorcycle: 2000 }
    assert.equal(voucherAmount({ kind: "climb_day", people: 3, nights: 5 }, prices), 24000)
    assert.equal(voucherAmount({ kind: "camping_night", people: 2, nights: 3 }, prices), 96000)
    assert.deepEqual(normalizeVoucher({ kind: "climb_day", people: 0, nights: 9 }), { kind: "climb_day", people: 1, nights: 1 })
  })

  it("only lets a voucher go forward: pay, use, or cancel", () => {
    assert.equal(canMoveVoucher("pending", "paid"), true)
    assert.equal(canMoveVoucher("pending", "redeemed"), false)
    assert.equal(canMoveVoucher("paid", "redeemed"), true)
    assert.equal(canMoveVoucher("redeemed", "cancelled"), false)
    assert.equal(canMoveVoucher("cancelled", "paid"), false)
  })
})

describe("pase de llegada", () => {
  const prices = { climbing: 8000, camping: 16000 }

  it("makes codes of its own kind that survive being retyped", () => {
    const code = generatePassCode()
    assert.match(code, /^PAS-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/)
    assert.equal(normalizePassCode(code.toLowerCase().replace(/-/g, " ")), code)
    assert.equal(normalizePassCode(generateVoucherCode()), null)
    assert.equal(normalizeCode(code), null)
  })

  it("applies the rules of each activity", () => {
    assert.deepEqual(normalizeTrip({ activity: "escalada", people: 3, climbers: 0, nights: 4 }), { activity: "escalada", people: 3, climbers: 3, nights: 0 })
    assert.deepEqual(normalizeTrip({ activity: "camping", people: 3, climbers: 9, nights: 0 }), { activity: "camping", people: 3, climbers: 3, nights: 1 })
    assert.equal(normalizeTrip({ activity: "camping", people: 0, climbers: 0, nights: 999 }).nights, 30)
  })

  it("owes what the tariff says: the day for climbing, per night for camping", () => {
    assert.equal(passTotal({ activity: "boulder", people: 3, climbers: 3, nights: 0 }, prices), 24000)
    assert.equal(passTotal({ activity: "camping", people: 2, climbers: 0, nights: 3 }, prices), 96000)
  })

  it("keeps the phone only when it looks like one", () => {
    assert.equal(normalizePhone("+57 300 123 4567"), "+573001234567")
    assert.equal(normalizePhone("300-123-4567"), "3001234567")
    assert.equal(normalizePhone("12345"), null)
    assert.equal(normalizePhone("1".repeat(16)), null)
  })
})

describe("fechas de los planes", () => {
  it("names the day of a calendar date without depending on the time zone", () => {
    assert.equal(weekdayKey("2026-12-19"), "sat")
    assert.equal(weekdayKey("2026-12-20"), "sun")
    assert.equal(dayLabel("2026-12-19", "es"), "19/12/2026")
    assert.equal(dayLabel("2026-12-19", "en"), "12/19/2026")
  })
})
