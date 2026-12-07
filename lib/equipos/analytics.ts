import type { EquipmentItemRentalRow, EquipmentItemRow } from "@/lib/equipos/item-queries"
import { EQUIPMENT_ITEM_CATEGORIES, isEquipmentItemCategory } from "@/lib/equipos/types"
import { toBogotaDate } from "@/lib/date"

export type RentalStatusFilter = "all" | "active" | "returned"

/** Rented alone, inside a combo, or both. */
export type RentalKindFilter = "all" | "single" | "combo"

export type EquipmentRentalFilters = {
  dateFrom?: string
  dateTo?: string
  /** Empty or undefined means all categories. */
  categories?: string[]
  itemId?: "all" | string
  status?: RentalStatusFilter
  kind?: RentalKindFilter
}

export type ComboRentalStat = {
  /** Combo id, or its name when the combo was deleted. */
  key: string
  name: string
  /** Times the combo was rented (not items). */
  rentals: number
  revenue: number
  /** What the same items cost rented one by one, minus what was charged. */
  discount: number
}

export type ComboAnalytics = {
  /** Combo rentals with at least one item in the filters. */
  comboRentals: number
  /** Item rentals that went inside a combo. */
  itemRentals: number
  /** Share of the filtered item rentals that went inside a combo. */
  itemSharePct: number
  revenue: number
  discount: number
  byCombo: ComboRentalStat[]
}

export type MonthlyRentalStat = {
  month: string
  rentals: number
  estimatedRevenue: number
  uniqueItems: number
  topCategory: string | null
  byCategory: Record<string, number>
}

export type CategoryRentalStat = {
  category: string
  itemCount: number
  rentals: number
  sharePct: number
  estimatedRevenue: number
  avgRentalsPerItem: number
}

export type ItemRentalStat = {
  itemId: string
  code: string
  name: string
  category: string
  talla: string | null
  price: number | null
  imageUrl: string | null
  status: string
  rentals: number
  activeCount: number
  estimatedRevenue: number
  lastRentedAt: string | null
  sharePct: number
}

export type WeekdayRentalStat = {
  /** 0 = Monday .. 6 = Sunday */
  dayIndex: number
  rentals: number
}

export type EquipmentRentalAnalytics = {
  filteredRentals: EquipmentItemRentalRow[]
  summary: {
    totalRentals: number
    activeRentals: number
    returnedRentals: number
    uniqueItemsRented: number
    totalMatchingItems: number
    utilizationPct: number
    estimatedRevenue: number
    pricedRentalsCount: number
    avgDurationDays: number | null
    avgMonthlyRentals: number
  }
  monthlySeries: MonthlyRentalStat[]
  bestMonth: MonthlyRentalStat | null
  bestRevenueMonth: MonthlyRentalStat | null
  byCategory: CategoryRentalStat[]
  byWeekday: WeekdayRentalStat[]
  itemStats: ItemRentalStat[]
  mostRentedItems: ItemRentalStat[]
  leastRentedItems: ItemRentalStat[]
  combos: ComboAnalytics
}

const DAY_MS = 24 * 60 * 60 * 1000
const MONTH_PATTERN = /^\d{4}-\d{2}/

function parseIsoDayUtc(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  return Date.UTC(year, month - 1, day)
}

/**
 * Days between the rental day and the return day, both in Bogotá. With the UTC date, a
 * return after 7 p.m. counted one extra day. Each rental is for one day (owner, 2026-12-06):
 * more than 1 here means the item came back late.
 */
export function durationDays(rentedAt: string, returnedAt: Date): number {
  const startMs = parseIsoDayUtc(rentedAt)
  const endMs = parseIsoDayUtc(toBogotaDate(returnedAt))
  if (startMs == null || endMs == null) return 1
  return Math.max(1, Math.round((endMs - startMs) / DAY_MS))
}

/** Item codes in natural order: "2" before "10", "EQ-999" before "EQ-1000". */
export function compareItemCodes(a: string, b: string): number {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" })
}

function listContinuousMonths(startMonth: string, endMonth: string): string[] {
  const [startYear, startMon] = startMonth.split("-").map(Number)
  const [endYear, endMon] = endMonth.split("-").map(Number)
  if (!startYear || !startMon || !endYear || !endMon) return []

  const totalMonths = (endYear - startYear) * 12 + (endMon - startMon) + 1
  if (totalMonths <= 0 || totalMonths > 120) {
    return []
  }

  const months: string[] = []
  let y = startYear
  let m = startMon
  for (let i = 0; i < totalMonths; i++) {
    months.push(`${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`)
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return months
}

function normalizeCategory(category: string): string {
  return isEquipmentItemCategory(category) ? category : "otros"
}

export function filterEquipmentRentals(
  rentals: EquipmentItemRentalRow[],
  filters: EquipmentRentalFilters,
): EquipmentItemRentalRow[] {
  const { dateFrom, dateTo, categories, itemId = "all", status = "all", kind = "all" } = filters
  const categorySet = categories && categories.length > 0 ? new Set(categories) : null

  return rentals.filter((rental) => {
    if (dateFrom && rental.rentedAt < dateFrom) return false
    if (dateTo && rental.rentedAt > dateTo) return false
    if (categorySet && !categorySet.has(normalizeCategory(rental.itemCategory))) return false
    if (itemId !== "all" && rental.itemId !== itemId) return false
    if (status === "active" && rental.returnedAt !== null) return false
    if (status === "returned" && rental.returnedAt === null) return false
    if (kind === "single" && rental.comboRentalId !== null) return false
    if (kind === "combo" && rental.comboRentalId === null) return false
    return true
  })
}

/** Combo figures of the filtered rentals. Each item keeps its share of the combo price. */
export function computeComboAnalytics(filteredRentals: EquipmentItemRentalRow[]): ComboAnalytics {
  const comboRentalIds = new Set<string>()
  const byCombo = new Map<string, ComboRentalStat & { ids: Set<string> }>()
  let itemRentals = 0
  let revenue = 0
  let discount = 0

  for (const rental of filteredRentals) {
    if (rental.comboRentalId === null) continue
    itemRentals += 1
    comboRentalIds.add(rental.comboRentalId)
    const share = rental.itemPrice ?? 0
    const saved = rental.listPrice != null && rental.itemPrice != null ? rental.listPrice - rental.itemPrice : 0
    revenue += share
    discount += saved

    const name = rental.comboName ?? "—"
    const key = rental.comboId ?? `name:${name}`
    const entry = byCombo.get(key) ?? { key, name, rentals: 0, revenue: 0, discount: 0, ids: new Set<string>() }
    entry.ids.add(rental.comboRentalId)
    entry.rentals = entry.ids.size
    entry.revenue += share
    entry.discount += saved
    byCombo.set(key, entry)
  }

  return {
    comboRentals: comboRentalIds.size,
    itemRentals,
    itemSharePct: filteredRentals.length > 0 ? (itemRentals / filteredRentals.length) * 100 : 0,
    revenue,
    discount,
    byCombo: [...byCombo.values()]
      .map(({ ids: _ids, ...stat }) => stat)
      .sort((a, b) => b.rentals - a.rentals || b.revenue - a.revenue || a.name.localeCompare(b.name)),
  }
}

export function computeEquipmentRentalAnalytics(
  items: EquipmentItemRow[],
  rentals: EquipmentItemRentalRow[],
  filters: EquipmentRentalFilters,
): EquipmentRentalAnalytics {
  const categorySet =
    filters.categories && filters.categories.length > 0 ? new Set(filters.categories) : null
  const itemFilter = filters.itemId ?? "all"

  const matchingItems = items.filter((item) => {
    if (categorySet && !categorySet.has(normalizeCategory(item.category))) {
      return false
    }
    if (itemFilter !== "all" && item.id !== itemFilter) return false
    return true
  })

  const filteredRentals = filterEquipmentRentals(rentals, filters)
  const totalRentals = filteredRentals.length

  let activeRentals = 0
  let returnedRentals = 0
  let estimatedRevenue = 0
  let pricedRentalsCount = 0
  let durationSum = 0

  const uniqueItemIds = new Set<string>()
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0]

  type MonthBucket = {
    rentals: number
    estimatedRevenue: number
    itemIds: Set<string>
    byCategory: Record<string, number>
  }
  const monthBuckets = new Map<string, MonthBucket>()

  type ItemAccumulator = {
    rentals: number
    activeCount: number
    estimatedRevenue: number
    lastRentedAt: string | null
  }
  const itemAcc = new Map<string, ItemAccumulator>()

  for (const rental of filteredRentals) {
    uniqueItemIds.add(rental.itemId)

    if (rental.returnedAt === null) {
      activeRentals += 1
    } else {
      returnedRentals += 1
      durationSum += durationDays(rental.rentedAt, rental.returnedAt)
    }

    if (rental.itemPrice != null) {
      estimatedRevenue += rental.itemPrice
      pricedRentalsCount += 1
    }

    const utcMs = parseIsoDayUtc(rental.rentedAt)
    if (utcMs != null) {
      const utcDay = new Date(utcMs).getUTCDay()
      const mondayIndex = (utcDay + 6) % 7
      weekdayCounts[mondayIndex] += 1
    }

    const monthMatch = MONTH_PATTERN.exec(rental.rentedAt)
    if (monthMatch) {
      const month = monthMatch[0]
      let bucket = monthBuckets.get(month)
      if (!bucket) {
        bucket = { rentals: 0, estimatedRevenue: 0, itemIds: new Set(), byCategory: {} }
        monthBuckets.set(month, bucket)
      }
      bucket.rentals += 1
      bucket.estimatedRevenue += rental.itemPrice ?? 0
      bucket.itemIds.add(rental.itemId)
      const cat = normalizeCategory(rental.itemCategory)
      bucket.byCategory[cat] = (bucket.byCategory[cat] ?? 0) + 1
    }

    const acc = itemAcc.get(rental.itemId) ?? {
      rentals: 0,
      activeCount: 0,
      estimatedRevenue: 0,
      lastRentedAt: null,
    }
    acc.rentals += 1
    if (rental.returnedAt === null) acc.activeCount += 1
    acc.estimatedRevenue += rental.itemPrice ?? 0
    if (!acc.lastRentedAt || rental.rentedAt > acc.lastRentedAt) {
      acc.lastRentedAt = rental.rentedAt
    }
    itemAcc.set(rental.itemId, acc)
  }

  // Monthly series spanning earliest..latest month (or filter bounds when rentals exist)
  const rawMonths = Array.from(monthBuckets.keys()).sort()
  let monthKeys: string[] = []
  if (rawMonths.length > 0) {
    const minRentalMonth = rawMonths[0]
    const maxRentalMonth = rawMonths[rawMonths.length - 1]
    const startMonth =
      filters.dateFrom && MONTH_PATTERN.test(filters.dateFrom)
        ? filters.dateFrom.slice(0, 7) < minRentalMonth
          ? filters.dateFrom.slice(0, 7)
          : minRentalMonth
        : minRentalMonth
    const endMonth =
      filters.dateTo && MONTH_PATTERN.test(filters.dateTo)
        ? filters.dateTo.slice(0, 7) > maxRentalMonth
          ? filters.dateTo.slice(0, 7)
          : maxRentalMonth
        : maxRentalMonth

    const continuous = listContinuousMonths(startMonth, endMonth)
    monthKeys = continuous.length > 0 ? continuous : rawMonths
  }

  const monthlySeries: MonthlyRentalStat[] = monthKeys.map((month) => {
    const bucket = monthBuckets.get(month)
    if (!bucket) {
      return {
        month,
        rentals: 0,
        estimatedRevenue: 0,
        uniqueItems: 0,
        topCategory: null,
        byCategory: {},
      }
    }

    let topCategory: string | null = null
    let topCategoryCount = 0
    for (const [cat, count] of Object.entries(bucket.byCategory)) {
      if (count > topCategoryCount) {
        topCategoryCount = count
        topCategory = cat
      }
    }

    return {
      month,
      rentals: bucket.rentals,
      estimatedRevenue: bucket.estimatedRevenue,
      uniqueItems: bucket.itemIds.size,
      topCategory,
      byCategory: bucket.byCategory,
    }
  })

  let bestMonth: MonthlyRentalStat | null = null
  let bestRevenueMonth: MonthlyRentalStat | null = null

  for (const m of monthlySeries) {
    if (
      !bestMonth ||
      m.rentals > bestMonth.rentals ||
      (m.rentals === bestMonth.rentals && m.estimatedRevenue > bestMonth.estimatedRevenue)
    ) {
      bestMonth = m
    }
    if (
      m.estimatedRevenue > 0 &&
      (!bestRevenueMonth || m.estimatedRevenue > bestRevenueMonth.estimatedRevenue)
    ) {
      bestRevenueMonth = m
    }
  }

  // Category stats
  const catStatsMap = new Map<string, CategoryRentalStat>()
  for (const cat of EQUIPMENT_ITEM_CATEGORIES) {
    catStatsMap.set(cat, {
      category: cat,
      itemCount: 0,
      rentals: 0,
      sharePct: 0,
      estimatedRevenue: 0,
      avgRentalsPerItem: 0,
    })
  }

  for (const item of matchingItems) {
    const cat = normalizeCategory(item.category)
    const entry = catStatsMap.get(cat)!
    entry.itemCount += 1
  }

  for (const rental of filteredRentals) {
    const cat = normalizeCategory(rental.itemCategory)
    const entry = catStatsMap.get(cat)!
    entry.rentals += 1
    entry.estimatedRevenue += rental.itemPrice ?? 0
  }

  const byCategory = Array.from(catStatsMap.values())
    .filter((entry) => entry.itemCount > 0 || entry.rentals > 0)
    .map((entry) => ({
      ...entry,
      sharePct: totalRentals > 0 ? (entry.rentals / totalRentals) * 100 : 0,
      avgRentalsPerItem: entry.itemCount > 0 ? entry.rentals / entry.itemCount : 0,
    }))
    .sort((a, b) => b.rentals - a.rentals || b.itemCount - a.itemCount)

  // Item stats (includes matching items with 0 rentals)
  const itemStats: ItemRentalStat[] = matchingItems.map((item) => {
    const acc = itemAcc.get(item.id)
    const count = acc?.rentals ?? 0
    return {
      itemId: item.id,
      code: item.code,
      name: item.name,
      category: normalizeCategory(item.category),
      talla: item.talla,
      price: item.price,
      imageUrl: item.imageUrl,
      status: item.status,
      rentals: count,
      activeCount: acc?.activeCount ?? 0,
      estimatedRevenue: acc?.estimatedRevenue ?? 0,
      lastRentedAt: acc?.lastRentedAt ?? null,
      sharePct: totalRentals > 0 ? (count / totalRentals) * 100 : 0,
    }
  })

  const mostRentedItems = [...itemStats].sort(
    (a, b) =>
      b.rentals - a.rentals ||
      b.estimatedRevenue - a.estimatedRevenue ||
      compareItemCodes(a.code, b.code),
  )

  const leastRentedItems = [...itemStats].sort((a, b) => {
    if (a.rentals !== b.rentals) return a.rentals - b.rentals
    const aLast = a.lastRentedAt ?? ""
    const bLast = b.lastRentedAt ?? ""
    if (aLast !== bLast) return aLast.localeCompare(bLast)
    return compareItemCodes(a.code, b.code)
  })

  const byWeekday: WeekdayRentalStat[] = weekdayCounts.map((count, dayIndex) => ({
    dayIndex,
    rentals: count,
  }))

  // Rentals of deleted items count in the totals, not in the use of today's inventory.
  const totalMatchingItems = matchingItems.length
  const uniqueItemsRented = matchingItems.filter((item) => uniqueItemIds.has(item.id)).length
  const utilizationPct =
    totalMatchingItems > 0 ? (uniqueItemsRented / totalMatchingItems) * 100 : 0

  return {
    filteredRentals,
    summary: {
      totalRentals,
      activeRentals,
      returnedRentals,
      uniqueItemsRented,
      totalMatchingItems,
      utilizationPct,
      estimatedRevenue,
      pricedRentalsCount,
      avgDurationDays: returnedRentals > 0 ? durationSum / returnedRentals : null,
      avgMonthlyRentals: monthlySeries.length > 0 ? totalRentals / monthlySeries.length : 0,
    },
    monthlySeries,
    bestMonth,
    bestRevenueMonth,
    byCategory,
    byWeekday,
    itemStats: mostRentedItems,
    mostRentedItems,
    leastRentedItems,
    combos: computeComboAnalytics(filteredRentals),
  }
}
