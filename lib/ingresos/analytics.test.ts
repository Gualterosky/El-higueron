import assert from "node:assert/strict"
import { test } from "node:test"
import { campingNow, computeVisitorAnalytics, filterVisitorEntries } from "./analytics"
import { addNights, calcVisitorTotal, countNights } from "./pricing"
import type { VisitorEntryRow } from "./types"

let next = 0
function entry(overrides: Partial<VisitorEntryRow>): VisitorEntryRow {
  const activity = overrides.activity ?? "escalada"
  const people = overrides.people ?? 1
  const nights = overrides.nights ?? (activity === "camping" ? 1 : 0)
  const unitPrice = overrides.unitPrice ?? (activity === "camping" ? 16000 : 8000)
  const expectedTotal = overrides.expectedTotal ?? calcVisitorTotal({ activity, people, nights, unitPrice })
  const entryDate = overrides.entryDate ?? "2026-12-05"
  return {
    id: `v${next++}`,
    activity,
    people,
    climbers: overrides.climbers ?? (activity === "camping" ? 0 : people),
    entryDate,
    entryTime: overrides.entryTime ?? "09:00",
    departureDate: overrides.departureDate ?? (activity === "camping" ? addNights(entryDate, nights) : null),
    nights,
    unitPrice,
    expectedTotal,
    amountPaid: overrides.amountPaid ?? expectedTotal,
    notes: "",
    registeredByName: null,
    createdAt: "2026-12-05T14:00:00.000Z",
  }
}

test("climbing is paid per person for the day; camping per person per night, climbing included", () => {
  assert.equal(calcVisitorTotal({ activity: "escalada", people: 5, nights: 0, unitPrice: 8000 }), 40000)
  assert.equal(calcVisitorTotal({ activity: "camping", people: 4, nights: 2, unitPrice: 16000 }), 128000)
  assert.equal(calcVisitorTotal({ activity: "camping", people: 4, nights: 0, unitPrice: 16000 }), 0)
  assert.equal(countNights("2026-12-30", "2027-01-02"), 3)
  assert.equal(countNights("2026-12-05", "2026-12-05"), 0)
  assert.equal(addNights("2026-12-31", 1), "2027-01-01")
})

test("the mix separates climbing only, camping that climbed and camping only, by people", () => {
  const rows = [
    entry({ activity: "escalada", people: 5 }),
    entry({ activity: "camping", people: 5, climbers: 3, nights: 2 }),
    entry({ activity: "camping", people: 2, climbers: 0 }),
  ]
  const { summary, mix } = computeVisitorAnalytics(rows, {}, "2026-12-06")
  assert.equal(summary.visitors, 12)
  assert.equal(summary.campingVisitors, 7)
  assert.equal(summary.campersWhoClimbed, 3)
  assert.equal(summary.campersOnly, 4)
  assert.equal(summary.totalClimbers, 8)
  assert.equal(summary.campersClimbPct?.toFixed(1), "42.9")
  assert.equal(summary.personNights, 12)
  assert.equal(summary.avgNights, 1.5)
  assert.deepEqual(
    mix.map(({ key, people }) => [key, people]),
    [
      ["soloClimbing", 5],
      ["boulder", 0],
      ["campingAndClimbing", 3],
      ["campingOnly", 4],
    ],
  )
})

test("revenue uses what was paid, and discounts are what was paid under the tariff", () => {
  const rows = [
    entry({ activity: "escalada", people: 2, amountPaid: 10000 }), // 16 000 expected
    entry({ activity: "escalada", people: 1, amountPaid: 9000 }), // 1 000 over
  ]
  const { summary } = computeVisitorAnalytics(rows, {}, "2026-12-06")
  assert.equal(summary.revenue, 19000)
  assert.equal(summary.expectedRevenue, 24000)
  assert.equal(summary.discountTotal, 6000)
  assert.equal(summary.discountedEntries, 1)
  assert.equal(summary.surplusTotal, 1000)
})

test("filters by date, activity and whether anyone climbed", () => {
  const rows = [
    entry({ activity: "escalada", entryDate: "2026-11-01" }),
    entry({ activity: "camping", climbers: 1, entryDate: "2026-12-01" }),
    entry({ activity: "camping", climbers: 0, entryDate: "2026-12-02" }),
  ]
  assert.equal(filterVisitorEntries(rows, { dateFrom: "2026-12-01" }).length, 2)
  assert.equal(filterVisitorEntries(rows, { activity: "camping", climbed: "no" }).length, 1)
  assert.equal(filterVisitorEntries(rows, { climbed: "yes" }).length, 2)
})

test("the monthly series keeps empty months and compares with the previous month and year", () => {
  const rows = [
    entry({ people: 3, entryDate: "2025-12-10" }),
    entry({ people: 4, entryDate: "2026-10-03" }),
    entry({ people: 6, entryDate: "2026-12-05" }),
  ]
  const analytics = computeVisitorAnalytics(rows, {}, "2026-12-06")
  assert.equal(analytics.monthlySeries.length, 13)
  assert.equal(analytics.monthlySeries[1].visitors, 0)
  assert.equal(analytics.bestMonth?.month, "2026-12")
  assert.equal(analytics.weakestMonth?.visitors, 0)
  assert.deepEqual(analytics.monthComparison, {
    month: "2026-12",
    current: { visitors: 6, revenue: 48000 },
    previousMonth: { month: "2026-11", visitors: 0, revenue: 0 },
    sameMonthLastYear: { month: "2025-12", visitors: 3, revenue: 24000 },
  })
})

test("weekdays, weekends with holidays, arrival hours and buckets", () => {
  const rows = [
    entry({ people: 2, entryDate: "2026-12-07", entryTime: "07:15" }), // Monday
    entry({ people: 4, entryDate: "2026-12-08", entryTime: "10:40" }), // Tuesday, holiday
    entry({ people: 10, entryDate: "2026-12-05", entryTime: "21:05" }), // Saturday
    entry({ activity: "camping", people: 3, nights: 5, entryDate: "2026-12-05" }),
  ]
  const analytics = computeVisitorAnalytics(rows, {}, "2026-12-09")
  assert.equal(analytics.byWeekday[0].visitors, 2)
  assert.equal(analytics.byWeekday[5].visitors, 13)
  assert.equal(analytics.byWeekday[5].days, 1)
  assert.deepEqual(analytics.dayType.weekday, { days: 1, visitors: 2, revenue: 16000, avgVisitorsPerDay: 2 })
  assert.equal(analytics.dayType.weekendOrHoliday.days, 2)
  assert.equal(analytics.busiestDay?.date, "2026-12-05")
  assert.equal(analytics.byHour[0].hour, 6)
  assert.equal(analytics.byHour.at(-1)?.hour, 21)
  assert.equal(analytics.byHour.find((h) => h.hour === 9)?.visitors, 3)
  assert.deepEqual(analytics.nightsDistribution.find((b) => b.bucket === "4+"), { bucket: "4+", groups: 1, people: 3 })
  assert.equal(analytics.groupSizes.find((b) => b.bucket === "10+")?.groups, 1)
})

test("no data gives empty results, not errors", () => {
  const analytics = computeVisitorAnalytics([], {}, "2026-12-06")
  assert.equal(analytics.summary.campersClimbPct, null)
  assert.equal(analytics.summary.avgGroupSize, null)
  assert.equal(analytics.monthlySeries.length, 0)
  assert.equal(analytics.bestMonth, null)
  assert.equal(analytics.monthComparison, null)
})

test("camping now: arrived on or before today and leaving after today", () => {
  const rows = [
    entry({ activity: "camping", entryDate: "2026-12-05", nights: 2 }), // leaves 12-07
    entry({ activity: "camping", entryDate: "2026-12-05", nights: 1 }), // left 12-06
    entry({ activity: "camping", entryDate: "2026-12-07", nights: 1 }), // not yet
    entry({ activity: "escalada", entryDate: "2026-12-06" }),
  ]
  assert.equal(campingNow(rows, "2026-12-06").length, 1)
})

test("boulder is charged like climbing, counted apart; an unknown arrival time stays out of the hours", () => {
  assert.equal(calcVisitorTotal({ activity: "boulder", people: 3, nights: 0, unitPrice: 8000 }), 24000)
  const rows = [entry({ activity: "boulder", people: 3, entryTime: "" }), entry({ people: 2, entryTime: "" })]
  const { summary, mix, byHour, monthlySeries } = computeVisitorAnalytics(rows, {}, "2026-12-06")
  assert.equal(summary.boulderVisitors, 3)
  assert.equal(summary.climbingVisitors, 2)
  assert.equal(summary.boulderRevenue, 24000)
  assert.equal(summary.totalClimbers, 5)
  assert.equal(mix.find((part) => part.key === "boulder")?.people, 3)
  assert.equal(monthlySeries[0].boulderVisitors, 3)
  assert.equal(byHour.reduce((sum, hour) => sum + hour.visitors, 0), 0)
})