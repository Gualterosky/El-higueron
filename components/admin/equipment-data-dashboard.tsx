"use client"

import { useMemo, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { bogotaToday } from "@/lib/date"
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  Download,
  Layers,
  Package,
  RotateCcw,
  TrendingUp,
  X,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  compareItemCodes,
  computeEquipmentRentalAnalytics,
  type ItemRentalStat,
  type RentalKindFilter,
  type RentalStatusFilter,
} from "@/lib/equipos/analytics"
import type { EquipmentItemRentalRow, EquipmentItemRow } from "@/lib/equipos/item-queries"
import { useEquipmentCategories } from "@/components/admin/equipment-categories-context"
import { isEquipmentItemStatus } from "@/lib/equipos/types"

type Props = {
  items: EquipmentItemRow[]
  rentals: EquipmentItemRentalRow[]
}

type DatePreset = "all" | "30d" | "90d" | "180d" | "year"
/** "custom" = dates typed by hand: no preset button is highlighted. */
type DateSelection = DatePreset | "custom"
type ItemSort = "most" | "least" | "revenue" | "code"
type MonthlyMetric = "rentals" | "revenue"

const CATEGORY_COLORS: Record<string, string> = {
  arnes: "#2f4a3c",
  gatos: "#e07a3e",
  crashpad: "#52796f",
  casco: "#d4a373",
  botas: "#84a98c",
  carpa: "#354f52",
  otros: "#8d99ae",
}

/** Colors of the categories added from the panel, in turn. */
const ADDED_CATEGORY_COLORS = ["#6d597a", "#b56576", "#457b9d", "#bc6c25", "#6a994e", "#9a8c98"]

const PRICE_FORMATTER = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
})

function combinedName(categoryLabel: string, name: string): string {
  const trimmed = name.trim()
  return trimmed ? `${categoryLabel} ${trimmed}` : categoryLabel
}

function formatMonthLabel(month: string, locale: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return month
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1))
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CO", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date)
}

function formatIsoDate(dateStr: string | null): string {
  if (!dateStr) return "—"
  const [y, m, d] = dateStr.split("-")
  if (!y || !m || !d) return dateStr
  return `${d}/${m}/${y}`
}

/** Calendar date `days` before an ISO date (pure UTC math, no timezone drift). */
function daysBefore(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)
}

function computePresetDates(preset: DatePreset): { from: string; to: string } {
  if (preset === "all") return { from: "", to: "" }
  const to = bogotaToday()
  if (preset === "year") {
    return { from: `${to.slice(0, 4)}-01-01`, to }
  }
  const days = preset === "30d" ? 30 : preset === "90d" ? 90 : 180
  return { from: daysBefore(to, days - 1), to }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value)
  if (/[",;\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function EquipmentDataDashboard({ items, rentals }: Props) {
  const t = useTranslations("Panel.equipment")
  const td = useTranslations("Panel.equipment.data")
  const { categories, categoryLabel } = useEquipmentCategories()
  const locale = useLocale()
  const categoryColor = (id: string) =>
    CATEGORY_COLORS[id] ??
    ADDED_CATEGORY_COLORS[
      Math.max(0, categories.filter((category) => !CATEGORY_COLORS[category.id]).findIndex((category) => category.id === id)) %
        ADDED_CATEGORY_COLORS.length
    ]

  const [preset, setPreset] = useState<DateSelection>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [itemFilter, setItemFilter] = useState<string>("all")
  const [statusFilter, setStatusFilter] = useState<RentalStatusFilter>("all")
  const [kindFilter, setKindFilter] = useState<RentalKindFilter>("all")
  const [monthlyMetric, setMonthlyMetric] = useState<MonthlyMetric>("rentals")
  const [itemSort, setItemSort] = useState<ItemSort>("most")

  const selectableItems = useMemo(() => {
    if (selectedCategories.length === 0) return items
    const allowed = new Set(selectedCategories)
    return items.filter((item) => allowed.has(item.category))
  }, [items, selectedCategories])

  const effectiveItemFilter = useMemo(() => {
    if (itemFilter === "all") return "all"
    return selectableItems.some((i) => i.id === itemFilter) ? itemFilter : "all"
  }, [itemFilter, selectableItems])

  const analytics = useMemo(
    () =>
      computeEquipmentRentalAnalytics(items, rentals, {
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        categories: selectedCategories,
        itemId: effectiveItemFilter,
        status: statusFilter,
        kind: kindFilter,
      }),
    [items, rentals, dateFrom, dateTo, selectedCategories, effectiveItemFilter, statusFilter, kindFilter],
  )

  const handlePresetChange = (next: DatePreset) => {
    setPreset(next)
    const { from, to } = computePresetDates(next)
    setDateFrom(from)
    setDateTo(to)
  }

  const handleCustomDates = (from: string, to: string) => {
    setPreset(from || to ? "custom" : "all")
    setDateFrom(from)
    setDateTo(to)
  }

  const updateCategories = (next: string[]) => {
    setSelectedCategories(next)
    if (next.length > 0 && itemFilter !== "all") {
      const selected = items.find((i) => i.id === itemFilter)
      if (!selected || !next.includes(selected.category)) {
        setItemFilter("all")
      }
    }
  }

  const toggleCategory = (cat: string) => {
    const next = selectedCategories.includes(cat)
      ? selectedCategories.filter((c) => c !== cat)
      : [...selectedCategories, cat]
    updateCategories(next)
  }

  const categoryButtonLabel = useMemo(() => {
    if (selectedCategories.length === 0) return td("filters.allCategories")
    if (selectedCategories.length <= 2) {
      return selectedCategories.map((cat) => categoryLabel(cat)).join(", ")
    }
    return td("filters.selectedCategoriesCount", { count: selectedCategories.length })
  }, [selectedCategories, categoryLabel, td])

  const handleResetFilters = () => {
    setPreset("all")
    setDateFrom("")
    setDateTo("")
    setSelectedCategories([])
    setItemFilter("all")
    setStatusFilter("all")
    setKindFilter("all")
  }

  const hasActiveFilters =
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    selectedCategories.length > 0 ||
    effectiveItemFilter !== "all" ||
    statusFilter !== "all" ||
    kindFilter !== "all"

  const monthlyChartData = useMemo(
    () =>
      analytics.monthlySeries.map((entry) => {
        const row: Record<string, string | number> = {
          month: entry.month,
          label: formatMonthLabel(entry.month, locale),
          rentals: entry.rentals,
          estimatedRevenue: entry.estimatedRevenue,
        }
        for (const { id } of categories) {
          row[id] = entry.byCategory[id] ?? 0
        }
        return row
      }),
    [analytics.monthlySeries, categories, locale],
  )

  const activeChartCategories = useMemo(
    () => analytics.byCategory.filter((c) => c.rentals > 0).map((c) => c.category),
    [analytics.byCategory],
  )

  const categoryChartData = useMemo(
    () =>
      analytics.byCategory.map((entry) => ({
        category: entry.category,
        label: categoryLabel(entry.category),
        rentals: entry.rentals,
        estimatedRevenue: entry.estimatedRevenue,
        avgPerItem: Number(entry.avgRentalsPerItem.toFixed(2)),
      })),
    [analytics.byCategory, categoryLabel],
  )

  const weekdayLabels = useMemo(() => {
    // 2026-11-30 is a Monday; iterate Mon..Sun in UTC so day names follow locale cleanly.
    const fmt = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CO", {
      weekday: "short",
      timeZone: "UTC",
    })
    return Array.from({ length: 7 }, (_, i) =>
      fmt.format(new Date(Date.UTC(2026, 10, 30 + i))),
    )
  }, [locale])

  const weekdayChartData = useMemo(
    () =>
      analytics.byWeekday.map((entry) => ({
        day: weekdayLabels[entry.dayIndex] ?? String(entry.dayIndex),
        rentals: entry.rentals,
      })),
    [analytics.byWeekday, weekdayLabels],
  )

  const peakWeekday = useMemo(() => {
    const sorted = [...analytics.byWeekday].sort((a, b) => b.rentals - a.rentals)
    return sorted[0]?.rentals ? sorted[0] : null
  }, [analytics.byWeekday])

  const sortedItems = useMemo(() => {
    const list = [...analytics.itemStats]
    if (itemSort === "least") return analytics.leastRentedItems
    if (itemSort === "revenue") {
      return list.sort(
        (a, b) =>
          b.estimatedRevenue - a.estimatedRevenue ||
          b.rentals - a.rentals ||
          compareItemCodes(a.code, b.code),
      )
    }
    if (itemSort === "code") {
      return list.sort((a, b) => compareItemCodes(a.code, b.code))
    }
    return analytics.mostRentedItems
  }, [analytics.itemStats, analytics.leastRentedItems, analytics.mostRentedItems, itemSort])

  const top5Items = analytics.mostRentedItems.slice(0, 5)
  const bottom5Items = analytics.leastRentedItems.slice(0, 5)
  const maxItemRentals = Math.max(1, top5Items[0]?.rentals ?? 0)

  const monthlyConfig: ChartConfig = {
    rentals: { label: td("charts.rentalsLabel"), color: "#2f4a3c" },
    estimatedRevenue: { label: td("charts.revenueLabel"), color: "#e07a3e" },
  }

  const categorySeriesConfig: ChartConfig = Object.fromEntries(
    categories.map(({ id: cat }) => [
      cat,
      { label: categoryLabel(cat), color: categoryColor(cat) },
    ]),
  )

  const handleExportCsv = () => {
    const headers = [
      td("csv.code"),
      td("csv.category"),
      td("csv.name"),
      td("csv.size"),
      td("csv.status"),
      td("csv.rentals"),
      td("csv.sharePct"),
      td("csv.estimatedRevenue"),
      td("csv.lastRentedAt"),
    ]
    // Excel in Spanish splits columns by ";" and writes decimals with a comma.
    const separator = locale === "en" ? "," : ";"
    const percent = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CO", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })
    const rows = sortedItems.map((item) => [
      `#${item.code}`,
      categoryLabel(item.category),
      item.name,
      item.talla ?? "",
      t(`status.${isEquipmentItemStatus(item.status) ? item.status : "disponible"}`),
      item.rentals,
      `${percent.format(item.sharePct)}%`,
      item.estimatedRevenue,
      item.lastRentedAt ?? "",
    ])
    const csv = [headers, ...rows]
      .map((line) => line.map(escapeCsvCell).join(separator))
      .join("\r\n")
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `rentas-equipos-${bogotaToday()}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      {/* ── Filters ────────────────────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base text-forest">{td("filters.title")}</CardTitle>
              <CardDescription>{td("filters.subtitle")}</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {hasActiveFilters && (
                <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters} className="gap-1.5">
                  <RotateCcw className="h-3.5 w-3.5" />
                  {td("filters.reset")}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={sortedItems.length === 0}
                className="gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                {td("exportCsv")}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(["all", "30d", "90d", "180d", "year"] as const).map((key) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={preset === key ? "default" : "outline"}
                onClick={() => handlePresetChange(key)}
                className={preset === key ? "bg-forest text-white hover:bg-forest/90" : ""}
              >
                {td(`presets.${key}`)}
              </Button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="space-y-1.5">
              <Label htmlFor="eq-date-from">{td("filters.dateFrom")}</Label>
              <Input
                id="eq-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => handleCustomDates(e.target.value, dateTo)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eq-date-to">{td("filters.dateTo")}</Label>
              <Input
                id="eq-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => handleCustomDates(dateFrom, e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eq-category">{td("filters.category")}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="eq-category"
                    type="button"
                    variant="outline"
                    className="h-9 w-full justify-between px-3 font-normal"
                  >
                    <span className="truncate">{categoryButtonLabel}</span>
                    <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-64 p-2">
                  <button
                    type="button"
                    onClick={() => updateCategories([])}
                    className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                  >
                    <Checkbox
                      checked={selectedCategories.length === 0}
                      tabIndex={-1}
                      aria-hidden
                    />
                    <span className="font-medium">{td("filters.allCategories")}</span>
                  </button>
                  <div className="my-1 border-t border-border/60" />
                  <div className="space-y-0.5">
                    {categories.map(({ id: cat }) => {
                      const checked = selectedCategories.includes(cat)
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategory(cat)}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                        >
                          <Checkbox checked={checked} tabIndex={-1} aria-hidden />
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: categoryColor(cat) }}
                          />
                          <span className="truncate">{categoryLabel(cat)}</span>
                        </button>
                      )
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eq-item">{td("filters.item")}</Label>
              <Select value={effectiveItemFilter} onValueChange={setItemFilter}>
                <SelectTrigger id="eq-item">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{td("filters.allItems")}</SelectItem>
                  {selectableItems.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      <div className="flex items-center gap-2">
                        <EquipmentThumb
                          imageUrl={item.imageUrl}
                          alt={item.name}
                          size="xs"
                        />
                        <span className="truncate">
                          #{item.code} ·{" "}
                          {combinedName(categoryLabel(item.category), item.name)}
                          {item.talla ? ` (${item.talla})` : ""}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eq-status">{td("filters.status")}</Label>
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as RentalStatusFilter)}
              >
                <SelectTrigger id="eq-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{td("filters.statusAll")}</SelectItem>
                  <SelectItem value="active">{td("filters.statusActive")}</SelectItem>
                  <SelectItem value="returned">{td("filters.statusReturned")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eq-kind">{td("filters.kind")}</Label>
              <Select value={kindFilter} onValueChange={(v) => setKindFilter(v as RentalKindFilter)}>
                <SelectTrigger id="eq-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{td("filters.kindAll")}</SelectItem>
                  <SelectItem value="single">{td("filters.kindSingle")}</SelectItem>
                  <SelectItem value="combo">{td("filters.kindCombo")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedCategories.map((cat) => (
                <Badge key={cat} variant="secondary" className="gap-1 pr-1">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: categoryColor(cat) }}
                  />
                  <span>{categoryLabel(cat)}</span>
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    aria-label={categoryLabel(cat)}
                    className="rounded-full p-0.5 hover:bg-black/10"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              <button
                type="button"
                onClick={() => updateCategories([])}
                className="px-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {td("filters.clearCategories")}
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── KPI summary ────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {td("kpis.totalRentals")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-forest">{analytics.summary.totalRentals}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {td("kpis.activeReturned", {
                active: analytics.summary.activeRentals,
                returned: analytics.summary.returnedRentals,
              })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {td("kpis.estimatedRevenue")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-forest">
              {PRICE_FORMATTER.format(analytics.summary.estimatedRevenue)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {td("kpis.pricedRentalsNote", {
                priced: analytics.summary.pricedRentalsCount,
                total: analytics.summary.totalRentals,
              })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {td("kpis.utilization")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-forest">
              {analytics.summary.utilizationPct.toFixed(0)}%
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {td("kpis.utilizationDetail", {
                used: analytics.summary.uniqueItemsRented,
                total: analytics.summary.totalMatchingItems,
              })}
              {analytics.summary.avgDurationDays != null
                ? ` · ${td("kpis.avgDuration", {
                  days: analytics.summary.avgDurationDays.toFixed(1),
                })}`
                : ""}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {td("kpis.bestMonth")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-forest">
              {analytics.bestMonth
                ? formatMonthLabel(analytics.bestMonth.month, locale)
                : "—"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {analytics.bestMonth
                ? td("kpis.bestMonthDetail", {
                  rentals: analytics.bestMonth.rentals,
                  revenue: PRICE_FORMATTER.format(analytics.bestMonth.estimatedRevenue),
                })
                : td("noData")}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ── Combos (section 6.b.3): each item counts the share of the combo price it got ── */}
      {analytics.combos.itemRentals > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-forest" aria-hidden />
              <CardTitle className="text-base">{td("combos.title")}</CardTitle>
            </div>
            <CardDescription>{td("combos.desc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">{td("combos.rentals")}</p>
                <p className="text-2xl font-bold text-forest">{analytics.combos.comboRentals}</p>
                <p className="text-xs text-muted-foreground">
                  {td("combos.itemsDetail", {
                    items: analytics.combos.itemRentals,
                    pct: analytics.combos.itemSharePct.toFixed(0),
                  })}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{td("combos.revenue")}</p>
                <p className="text-2xl font-bold text-forest">{PRICE_FORMATTER.format(analytics.combos.revenue)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{td("combos.discount")}</p>
                <p className="text-2xl font-bold text-orange-dark">{PRICE_FORMATTER.format(analytics.combos.discount)}</p>
                <p className="text-xs text-muted-foreground">{td("combos.discountDetail")}</p>
              </div>
            </div>
            <div className="overflow-x-auto rounded-lg border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{td("combos.name")}</TableHead>
                    <TableHead className="text-right">{td("combos.rentals")}</TableHead>
                    <TableHead className="text-right">{td("combos.revenue")}</TableHead>
                    <TableHead className="text-right">{td("combos.discount")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {analytics.combos.byCombo.map((combo) => (
                    <TableRow key={combo.key}>
                      <TableCell className="font-medium">{combo.name}</TableCell>
                      <TableCell className="text-right">{combo.rentals}</TableCell>
                      <TableCell className="text-right">{PRICE_FORMATTER.format(combo.revenue)}</TableCell>
                      <TableCell className="text-right">{PRICE_FORMATTER.format(combo.discount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Viability insights ─────────────────────────────────────────── */}
      {analytics.monthlySeries.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-forest/30 bg-forest/5">
            <CardContent className="flex items-start gap-3 pt-6">
              <TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-forest">
                  {td("insights.mostViableMonth")}
                </p>
                <p className="text-lg font-semibold text-foreground">
                  {analytics.bestMonth
                    ? formatMonthLabel(analytics.bestMonth.month, locale)
                    : "—"}
                </p>
                {analytics.bestMonth && (
                  <p className="text-xs text-muted-foreground">
                    {td("insights.monthSummary", {
                      rentals: analytics.bestMonth.rentals,
                      items: analytics.bestMonth.uniqueItems,
                      category: analytics.bestMonth.topCategory
                        ? categoryLabel(analytics.bestMonth.topCategory)
                        : "—",
                    })}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start gap-3 pt-6">
              <Calendar className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {td("insights.monthlyAverage")}
                </p>
                <p className="text-lg font-semibold text-foreground">
                  {td("insights.avgValue", {
                    avg: analytics.summary.avgMonthlyRentals.toFixed(1),
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {peakWeekday
                    ? td("insights.peakDay", {
                      day: weekdayLabels[peakWeekday.dayIndex] ?? "",
                      rentals: peakWeekday.rentals,
                    })
                    : td("noData")}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── Monthly & breakdown charts ─────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">{td("charts.monthlyTrendTitle")}</CardTitle>
                <CardDescription>{td("charts.monthlyTrendDesc")}</CardDescription>
              </div>
              <div className="flex rounded-lg border border-border/60 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMonthlyMetric("rentals")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${monthlyMetric === "rentals"
                      ? "bg-forest text-white"
                      : "text-muted-foreground hover:text-foreground"
                    }`}
                >
                  {td("charts.rentalsLabel")}
                </button>
                <button
                  type="button"
                  onClick={() => setMonthlyMetric("revenue")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${monthlyMetric === "revenue"
                      ? "bg-orange text-white"
                      : "text-muted-foreground hover:text-foreground"
                    }`}
                >
                  {td("charts.revenueLabel")}
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {monthlyChartData.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">{td("noData")}</p>
            ) : (
              <ChartContainer config={monthlyConfig} className="h-64 w-full">
                <LineChart data={monthlyChartData}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    width={monthlyMetric === "revenue" ? 64 : 28}
                    tickFormatter={(v) =>
                      monthlyMetric === "revenue"
                        ? `${Math.round(Number(v) / 1000)}k`
                        : String(v)
                    }
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line
                    type="monotone"
                    dataKey={monthlyMetric === "rentals" ? "rentals" : "estimatedRevenue"}
                    stroke={monthlyMetric === "rentals" ? "#2f4a3c" : "#e07a3e"}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{td("charts.monthlyByCategoryTitle")}</CardTitle>
            <CardDescription>{td("charts.monthlyByCategoryDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {monthlyChartData.length === 0 || activeChartCategories.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">{td("noData")}</p>
            ) : (
              <ChartContainer config={categorySeriesConfig} className="h-64 w-full">
                <BarChart data={monthlyChartData}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Legend />
                  {activeChartCategories.map((cat) => (
                    <Bar
                      key={cat}
                      dataKey={cat}
                      stackId="cat"
                      fill={categoryColor(cat)}
                      radius={[2, 2, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{td("charts.byCategoryTitle")}</CardTitle>
            <CardDescription>{td("charts.byCategoryDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {categoryChartData.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">{td("noData")}</p>
            ) : (
              <ChartContainer config={monthlyConfig} className="h-64 w-full">
                <BarChart data={categoryChartData}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="rentals" fill="#2f4a3c" radius={4} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{td("charts.byWeekdayTitle")}</CardTitle>
            <CardDescription>{td("charts.byWeekdayDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.summary.totalRentals === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">{td("noData")}</p>
            ) : (
              <ChartContainer config={monthlyConfig} className="h-64 w-full">
                <BarChart data={weekdayChartData}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="rentals" fill="#e07a3e" radius={4} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Most vs Least rented items ─────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ItemRankingCard
          title={td("ranking.mostTitle")}
          description={td("ranking.mostDesc")}
          items={top5Items}
          maxRentals={maxItemRentals}
          variant="most"
        />
        <ItemRankingCard
          title={td("ranking.leastTitle")}
          description={td("ranking.leastDesc")}
          items={bottom5Items}
          maxRentals={maxItemRentals}
          variant="least"
        />
      </div>

      {/* ── Monthly historical table ───────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{td("monthlyTable.title")}</CardTitle>
          <CardDescription>{td("monthlyTable.desc")}</CardDescription>
        </CardHeader>
        <CardContent>
          {analytics.monthlySeries.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{td("noData")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{td("monthlyTable.month")}</TableHead>
                    <TableHead className="text-right">{td("monthlyTable.rentals")}</TableHead>
                    <TableHead className="text-right">{td("monthlyTable.uniqueItems")}</TableHead>
                    <TableHead>{td("monthlyTable.topCategory")}</TableHead>
                    <TableHead className="text-right">{td("monthlyTable.revenue")}</TableHead>
                    <TableHead>{td("monthlyTable.viability")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...analytics.monthlySeries].reverse().map((m) => {
                    const aboveAvg = m.rentals >= analytics.summary.avgMonthlyRentals
                    return (
                      <TableRow key={m.month}>
                        <TableCell className="font-medium">
                          {formatMonthLabel(m.month, locale)}
                        </TableCell>
                        <TableCell className="text-right font-semibold">{m.rentals}</TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {m.uniqueItems}
                        </TableCell>
                        <TableCell>
                          {m.topCategory
                            ? categoryLabel(m.topCategory)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {PRICE_FORMATTER.format(m.estimatedRevenue)}
                        </TableCell>
                        <TableCell>
                          {m.rentals === 0 ? (
                            <Badge variant="secondary">{td("monthlyTable.noMovement")}</Badge>
                          ) : aboveAvg ? (
                            <Badge className="gap-1 border-transparent bg-forest text-white">
                              <ArrowUpRight className="h-3 w-3" />
                              {td("monthlyTable.aboveAvg")}
                            </Badge>
                          ) : (
                            <Badge className="gap-1 border-transparent bg-orange/15 text-orange-dark">
                              <ArrowDownRight className="h-3 w-3" />
                              {td("monthlyTable.belowAvg")}
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Detailed item breakdown table ──────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">{td("itemTable.title")}</CardTitle>
              <CardDescription>
                {td("itemTable.desc", { count: sortedItems.length })}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="eq-item-sort" className="text-xs text-muted-foreground">
                {td("itemTable.sortBy")}
              </Label>
              <Select value={itemSort} onValueChange={(v) => setItemSort(v as ItemSort)}>
                <SelectTrigger id="eq-item-sort" className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="most">{td("itemTable.sortMost")}</SelectItem>
                  <SelectItem value="least">{td("itemTable.sortLeast")}</SelectItem>
                  <SelectItem value="revenue">{td("itemTable.sortRevenue")}</SelectItem>
                  <SelectItem value="code">{td("itemTable.sortCode")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {sortedItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{td("noItems")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{td("itemTable.code")}</TableHead>
                    <TableHead>{td("itemTable.equipment")}</TableHead>
                    <TableHead>{td("itemTable.status")}</TableHead>
                    <TableHead className="text-right">{td("itemTable.rentals")}</TableHead>
                    <TableHead className="text-right">{td("itemTable.share")}</TableHead>
                    <TableHead className="text-right">{td("itemTable.revenue")}</TableHead>
                    <TableHead>{td("itemTable.lastRented")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedItems.map((item) => {
                    const statusKey = isEquipmentItemStatus(item.status)
                      ? item.status
                      : "disponible"
                    return (
                      <TableRow key={item.itemId}>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          #{item.code}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <EquipmentThumb
                              imageUrl={item.imageUrl}
                              alt={item.name}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">
                                {combinedName(
                                  categoryLabel(item.category),
                                  item.name,
                                )}
                              </p>
                              {item.talla && (
                                <p className="text-xs text-muted-foreground">
                                  {t("tallaLabel")}: {item.talla}
                                </p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={
                              statusKey === "disponible"
                                ? "border-transparent bg-forest text-white"
                                : statusKey === "rentado"
                                  ? "border-transparent bg-orange text-white"
                                  : "border-transparent bg-muted text-muted-foreground"
                            }
                          >
                            {t(`status.${statusKey}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold">{item.rentals}</TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {item.sharePct.toFixed(1)}%
                        </TableCell>
                        <TableCell className="text-right">
                          {item.price != null || item.estimatedRevenue > 0
                            ? PRICE_FORMATTER.format(item.estimatedRevenue)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {formatIsoDate(item.lastRentedAt)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function EquipmentThumb({
  imageUrl,
  alt,
  size = "md",
}: {
  imageUrl: string | null
  alt: string
  size?: "xs" | "sm" | "md"
}) {
  const boxClass =
    size === "xs"
      ? "h-6 w-6 rounded"
      : size === "sm"
        ? "h-11 w-11 rounded-md"
        : "h-14 w-14 rounded-lg"
  const iconClass =
    size === "xs" ? "h-3.5 w-3.5" : size === "sm" ? "h-5 w-5" : "h-6 w-6"

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-beige/40 ${boxClass}`}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async" src={imageUrl} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <Package className={`${iconClass} text-forest/50`} />
      )}
    </div>
  )
}

function ItemRankingCard({
  title,
  description,
  items,
  maxRentals,
  variant,
}: {
  title: string
  description: string
  items: ItemRentalStat[]
  maxRentals: number
  variant: "most" | "least"
}) {
  const t = useTranslations("Panel.equipment")
  const td = useTranslations("Panel.equipment.data")
  const { categoryLabel } = useEquipmentCategories()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{td("noItems")}</p>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const barPct = maxRentals > 0 ? Math.round((item.rentals / maxRentals) * 100) : 0
              return (
                <div
                  key={item.itemId}
                  className="flex items-center gap-3 rounded-lg border border-border/60 p-3"
                >
                  <EquipmentThumb imageUrl={item.imageUrl} alt={item.name} size="md" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">#{item.code}</span>
                        <span className="truncate text-sm font-medium text-foreground">
                          {combinedName(categoryLabel(item.category), item.name)}
                        </span>
                        {item.talla && (
                          <span className="text-xs text-muted-foreground">({item.talla})</span>
                        )}
                      </div>
                      <Badge
                        variant={item.rentals === 0 ? "secondary" : "default"}
                        className={
                          item.rentals === 0
                            ? ""
                            : variant === "most"
                              ? "border-transparent bg-forest text-white"
                              : "border-transparent bg-orange text-white"
                        }
                      >
                        {td("ranking.rentalsCount", { count: item.rentals })}
                      </Badge>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${
                          variant === "most" ? "bg-forest" : "bg-orange"
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        {item.lastRentedAt
                          ? td("ranking.lastRented", { date: formatIsoDate(item.lastRentedAt) })
                          : td("ranking.neverRented")}
                      </span>
                      {(item.price != null || item.estimatedRevenue > 0) && (
                        <span>{PRICE_FORMATTER.format(item.estimatedRevenue)}</span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
