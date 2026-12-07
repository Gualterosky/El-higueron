import { isWeekendOrHoliday } from "@/lib/colombia-holidays"
import type { VisitorActivity, VisitorEntryRow } from "@/lib/ingresos/types"

/**
 * Pure analytics of the visitor entries ("Ingresos" > Datos). Runs in the browser
 * over the rows the page already loaded, like lib/equipos/analytics.ts.
 * "Visitors" are people (the sum of `people`), not registrations.
 */

export type ClimbedFilter = "all" | "yes" | "no"

export type VisitorFilters = {
  dateFrom?: string
  dateTo?: string
  activity?: "all" | VisitorActivity
  /** yes = groups where someone climbed (climbing and boulder groups always), no = camping only. */
  climbed?: ClimbedFilter
}

export type MonthlyVisitorStat = {
  month: string
  entries: number
  visitors: number
  climbingVisitors: number
  boulderVisitors: number
  campingVisitors: number
  campersWhoClimbed: number
  revenue: number
  climbingRevenue: number
  boulderRevenue: number
  campingRevenue: number
  personNights: number
}

export type PeriodTotals = { visitors: number; revenue: number }

export type MonthComparison = {
  month: string
  current: PeriodTotals
  previousMonth: PeriodTotals & { month: string }
  sameMonthLastYear: PeriodTotals & { month: string }
}

export type WeekdayVisitorStat = {
  /** 0 = Monday .. 6 = Sunday */
  dayIndex: number
  visitors: number
  climbingVisitors: number
  boulderVisitors: number
  campingVisitors: number
  /** Distinct dates with visits on that weekday. */
  days: number
  avgVisitorsPerDay: number
}

export type DayTypeStat = { days: number; visitors: number; revenue: number; avgVisitorsPerDay: number }

export type HourStat = { hour: number; visitors: number; entries: number }

export type BucketStat = { bucket: string; groups: number; people: number }

export type MixKey = "soloClimbing" | "boulder" | "campingAndClimbing" | "campingOnly"

export type MixStat = { key: MixKey; people: number; pct: number }

export type VisitorAnalytics = {
  filteredEntries: VisitorEntryRow[]
  summary: {
    entries: number
    visitors: number
    climbingVisitors: number
    boulderVisitors: number
    campingVisitors: number
    campersWhoClimbed: number
    campersOnly: number
    /** % of campers who also climbed; null without campers. */
    campersClimbPct: number | null
    /** Everyone who climbed: climbing and boulder visitors + campers who climbed. */
    totalClimbers: number
    revenue: number
    climbingRevenue: number
    boulderRevenue: number
    campingRevenue: number
    expectedRevenue: number
    /** Sum of what was paid under the tariff. */
    discountTotal: number
    discountedEntries: number
    /** Sum of what was paid over the tariff. */
    surplusTotal: number
    avgRevenuePerVisitor: number | null
    personNights: number
    campingStays: number
    avgNights: number | null
    avgGroupSize: number | null
    daysWithVisits: number
    avgVisitorsPerDay: number | null
  }
  mix: MixStat[]
  monthlySeries: MonthlyVisitorStat[]
  bestMonth: MonthlyVisitorStat | null
  weakestMonth: MonthlyVisitorStat | null
  bestRevenueMonth: MonthlyVisitorStat | null
  monthComparison: MonthComparison | null
  busiestDay: { date: string; visitors: number } | null
  byWeekday: WeekdayVisitorStat[]
  dayType: { weekday: DayTypeStat; weekendOrHoliday: DayTypeStat }
  byHour: HourStat[]
  nightsDistribution: BucketStat[]
  groupSizes: BucketStat[]
}

const MAX_MONTHS = 120

function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7)
}

function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split("-").map(Number)
  const index = year * 12 + (mon - 1) + delta
  const y = Math.floor(index / 12)
  const m = (index % 12) + 1
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`
}

function listMonths(start: string, end: string): string[] {
  const months: string[] = []
  for (let month = start; month <= end && months.length < MAX_MONTHS; month = shiftMonth(month, 1)) {
    months.push(month)
  }
  return months
}

/** 0 = Monday .. 6 = Sunday, from an ISO date. */
function weekdayIndex(isoDate: string): number {
  const day = new Date(Date.parse(`${isoDate}T00:00:00Z`)).getUTCDay()
  return (day + 6) % 7
}

function emptyMonth(month: string): MonthlyVisitorStat {
  return {
    month,
    entries: 0,
    visitors: 0,
    climbingVisitors: 0,
    boulderVisitors: 0,
    campingVisitors: 0,
    campersWhoClimbed: 0,
    revenue: 0,
    climbingRevenue: 0,
    boulderRevenue: 0,
    campingRevenue: 0,
    personNights: 0,
  }
}

function addToMonth(stat: MonthlyVisitorStat, entry: VisitorEntryRow) {
  stat.entries += 1
  stat.visitors += entry.people
  stat.revenue += entry.amountPaid
  if (entry.activity === "escalada") {
    stat.climbingVisitors += entry.people
    stat.climbingRevenue += entry.amountPaid
  } else if (entry.activity === "boulder") {
    stat.boulderVisitors += entry.people
    stat.boulderRevenue += entry.amountPaid
  } else {
    stat.campingVisitors += entry.people
    stat.campersWhoClimbed += entry.climbers
    stat.campingRevenue += entry.amountPaid
    stat.personNights += entry.people * entry.nights
  }
}

export function filterVisitorEntries(entries: VisitorEntryRow[], filters: VisitorFilters): VisitorEntryRow[] {
  const { dateFrom, dateTo, activity = "all", climbed = "all" } = filters
  return entries.filter((entry) => {
    if (dateFrom && entry.entryDate < dateFrom) return false
    if (dateTo && entry.entryDate > dateTo) return false
    if (activity !== "all" && entry.activity !== activity) return false
    if (climbed === "yes" && entry.climbers === 0) return false
    if (climbed === "no" && entry.climbers > 0) return false
    return true
  })
}

/** Camping groups that are in the park on `today` (arrived, not gone yet). */
export function campingNow(entries: VisitorEntryRow[], today: string): VisitorEntryRow[] {
  return entries.filter(
    (entry) =>
      entry.activity === "camping" &&
      entry.entryDate <= today &&
      entry.departureDate != null &&
      entry.departureDate > today,
  )
}

function nightsBucket(nights: number): string {
  return nights >= 4 ? "4+" : String(Math.max(1, nights))
}

function groupBucket(people: number): string {
  if (people <= 1) return "1"
  if (people === 2) return "2"
  if (people <= 4) return "3-4"
  if (people <= 9) return "5-9"
  return "10+"
}

const NIGHT_BUCKETS = ["1", "2", "3", "4+"]
const GROUP_BUCKETS = ["1", "2", "3-4", "5-9", "10+"]

function ratio(value: number, total: number): number | null {
  return total > 0 ? value / total : null
}

export function computeVisitorAnalytics(
  entries: VisitorEntryRow[],
  filters: VisitorFilters,
  today: string,
): VisitorAnalytics {
  const filtered = filterVisitorEntries(entries, filters)

  let visitors = 0
  let climbingVisitors = 0
  let boulderVisitors = 0
  let campingVisitors = 0
  let campersWhoClimbed = 0
  let revenue = 0
  let climbingRevenue = 0
  let boulderRevenue = 0
  let campingRevenue = 0
  let expectedRevenue = 0
  let discountTotal = 0
  let discountedEntries = 0
  let surplusTotal = 0
  let personNights = 0
  let campingStays = 0
  let nightsSum = 0

  const months = new Map<string, MonthlyVisitorStat>()
  const days = new Map<string, number>()
  const dayRevenue = new Map<string, number>()
  const weekdays = Array.from({ length: 7 }, (_, dayIndex) => ({
    dayIndex,
    visitors: 0,
    climbingVisitors: 0,
    boulderVisitors: 0,
    campingVisitors: 0,
    dates: new Set<string>(),
  }))
  const hours = new Map<number, HourStat>()
  const nightBuckets = new Map(NIGHT_BUCKETS.map((bucket) => [bucket, { bucket, groups: 0, people: 0 }]))
  const groupBuckets = new Map(GROUP_BUCKETS.map((bucket) => [bucket, { bucket, groups: 0, people: 0 }]))

  for (const entry of filtered) {
    visitors += entry.people
    revenue += entry.amountPaid
    expectedRevenue += entry.expectedTotal
    const diff = entry.expectedTotal - entry.amountPaid
    if (diff > 0) {
      discountTotal += diff
      discountedEntries += 1
    } else if (diff < 0) {
      surplusTotal -= diff
    }

    const weekday = weekdays[weekdayIndex(entry.entryDate)]
    weekday.visitors += entry.people
    weekday.dates.add(entry.entryDate)

    if (entry.activity === "escalada") {
      climbingVisitors += entry.people
      climbingRevenue += entry.amountPaid
      weekday.climbingVisitors += entry.people
    } else if (entry.activity === "boulder") {
      boulderVisitors += entry.people
      boulderRevenue += entry.amountPaid
      weekday.boulderVisitors += entry.people
    } else {
      campingVisitors += entry.people
      campersWhoClimbed += entry.climbers
      campingRevenue += entry.amountPaid
      personNights += entry.people * entry.nights
      campingStays += 1
      nightsSum += entry.nights
      weekday.campingVisitors += entry.people
      const bucket = nightBuckets.get(nightsBucket(entry.nights))
      if (bucket) {
        bucket.groups += 1
        bucket.people += entry.people
      }
    }

    const month = monthOf(entry.entryDate)
    const monthStat = months.get(month) ?? emptyMonth(month)
    addToMonth(monthStat, entry)
    months.set(month, monthStat)

    days.set(entry.entryDate, (days.get(entry.entryDate) ?? 0) + entry.people)
    dayRevenue.set(entry.entryDate, (dayRevenue.get(entry.entryDate) ?? 0) + entry.amountPaid)

    // Unknown time ("") stays out: Number("") would count it at midnight.
    const hour = entry.entryTime ? Number(entry.entryTime.slice(0, 2)) : Number.NaN
    if (Number.isInteger(hour) && hour >= 0 && hour < 24) {
      const hourStat = hours.get(hour) ?? { hour, visitors: 0, entries: 0 }
      hourStat.visitors += entry.people
      hourStat.entries += 1
      hours.set(hour, hourStat)
    }

    const group = groupBuckets.get(groupBucket(entry.people))
    if (group) {
      group.groups += 1
      group.people += entry.people
    }
  }

  // ── Monthly series (continuous, with empty months) ──────────────────────────
  const dataMonths = [...months.keys()].sort()
  const monthlySeries =
    dataMonths.length > 0
      ? listMonths(dataMonths[0], dataMonths[dataMonths.length - 1]).map(
          (month) => months.get(month) ?? emptyMonth(month),
        )
      : []

  const byVisitors = [...monthlySeries].sort((a, b) => b.visitors - a.visitors || a.month.localeCompare(b.month))
  const bestMonth = byVisitors[0]?.visitors ? byVisitors[0] : null
  const weakestMonth =
    monthlySeries.length > 1
      ? [...monthlySeries].sort((a, b) => a.visitors - b.visitors || a.month.localeCompare(b.month))[0]
      : null
  const byRevenue = [...monthlySeries].sort((a, b) => b.revenue - a.revenue || a.month.localeCompare(b.month))
  const bestRevenueMonth = byRevenue[0]?.revenue ? byRevenue[0] : null

  // ── Month comparison: the month of the range end (or today) ─────────────────
  const referenceMonth = monthOf(filters.dateTo || today)
  const totalsOf = (month: string): PeriodTotals => {
    const stat = months.get(month)
    return { visitors: stat?.visitors ?? 0, revenue: stat?.revenue ?? 0 }
  }
  const previous = shiftMonth(referenceMonth, -1)
  const lastYear = shiftMonth(referenceMonth, -12)
  const monthComparison: MonthComparison | null =
    filtered.length > 0
      ? {
          month: referenceMonth,
          current: totalsOf(referenceMonth),
          previousMonth: { month: previous, ...totalsOf(previous) },
          sameMonthLastYear: { month: lastYear, ...totalsOf(lastYear) },
        }
      : null

  // ── Days ─────────────────────────────────────────────────────────────────────
  let busiestDay: { date: string; visitors: number } | null = null
  const weekdayType: DayTypeStat = { days: 0, visitors: 0, revenue: 0, avgVisitorsPerDay: 0 }
  const weekendType: DayTypeStat = { days: 0, visitors: 0, revenue: 0, avgVisitorsPerDay: 0 }
  for (const [date, people] of days) {
    if (!busiestDay || people > busiestDay.visitors || (people === busiestDay.visitors && date > busiestDay.date)) {
      busiestDay = { date, visitors: people }
    }
    const type = isWeekendOrHoliday(date) ? weekendType : weekdayType
    type.days += 1
    type.visitors += people
    type.revenue += dayRevenue.get(date) ?? 0
  }
  for (const type of [weekdayType, weekendType]) {
    type.avgVisitorsPerDay = type.days > 0 ? type.visitors / type.days : 0
  }

  const byWeekday: WeekdayVisitorStat[] = weekdays.map(({ dates, ...rest }) => ({
    ...rest,
    days: dates.size,
    avgVisitorsPerDay: dates.size > 0 ? rest.visitors / dates.size : 0,
  }))

  // ── Arrival hour: at least 6:00–18:00 so the chart keeps its shape ──────────
  const hourKeys = [...hours.keys()]
  const firstHour = Math.min(6, ...hourKeys)
  const lastHour = Math.max(18, ...hourKeys)
  const byHour: HourStat[] = []
  for (let hour = firstHour; hour <= lastHour; hour++) {
    byHour.push(hours.get(hour) ?? { hour, visitors: 0, entries: 0 })
  }

  const campersOnly = campingVisitors - campersWhoClimbed
  const mix: MixStat[] = (
    [
      ["soloClimbing", climbingVisitors],
      ["boulder", boulderVisitors],
      ["campingAndClimbing", campersWhoClimbed],
      ["campingOnly", campersOnly],
    ] as const
  ).map(([key, people]) => ({ key, people, pct: visitors > 0 ? (people / visitors) * 100 : 0 }))

  const campersClimbRatio = ratio(campersWhoClimbed, campingVisitors)

  return {
    filteredEntries: filtered,
    summary: {
      entries: filtered.length,
      visitors,
      climbingVisitors,
      boulderVisitors,
      campingVisitors,
      campersWhoClimbed,
      campersOnly,
      campersClimbPct: campersClimbRatio == null ? null : campersClimbRatio * 100,
      totalClimbers: climbingVisitors + boulderVisitors + campersWhoClimbed,
      revenue,
      climbingRevenue,
      boulderRevenue,
      campingRevenue,
      expectedRevenue,
      discountTotal,
      discountedEntries,
      surplusTotal,
      avgRevenuePerVisitor: ratio(revenue, visitors),
      personNights,
      campingStays,
      avgNights: ratio(nightsSum, campingStays),
      avgGroupSize: ratio(visitors, filtered.length),
      daysWithVisits: days.size,
      avgVisitorsPerDay: ratio(visitors, days.size),
    },
    mix,
    monthlySeries,
    bestMonth,
    weakestMonth,
    bestRevenueMonth,
    monthComparison,
    busiestDay,
    byWeekday,
    dayType: { weekday: weekdayType, weekendOrHoliday: weekendType },
    byHour,
    nightsDistribution: [...nightBuckets.values()],
    groupSizes: [...groupBuckets.values()],
  }
}
