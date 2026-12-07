"use client"

import { useMemo, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Download,
  Minus,
  RotateCcw,
  TrendingDown,
  TrendingUp,
} from "lucide-react"
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, XAxis, YAxis } from "recharts"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { bogotaToday } from "@/lib/date"
import {
  computeVisitorAnalytics,
  type ClimbedFilter,
  type PeriodTotals,
} from "@/lib/ingresos/analytics"
import {
  formatCop,
  formatIsoDate,
  formatMonthLabel,
  KIND_COLORS,
  visitorKind,
} from "@/lib/ingresos/format"
import type { VisitorActivity, VisitorEntryRow } from "@/lib/ingresos/types"

type DatePreset = "all" | "30d" | "90d" | "180d" | "year"
/** "custom" = dates typed by hand: no preset button is highlighted. */
type DateSelection = DatePreset | "custom"
type MonthlyMetric = "visitors" | "revenue"

const CLIMBING_COLOR = "#2f4a3c"
const BOULDER_COLOR = KIND_COLORS.boulder
const CAMPING_COLOR = "#e07a3e"

function daysBefore(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)
}

function presetDates(preset: DatePreset): { from: string; to: string } {
  if (preset === "all") return { from: "", to: "" }
  const to = bogotaToday()
  if (preset === "year") return { from: `${to.slice(0, 4)}-01-01`, to }
  const days = preset === "30d" ? 30 : preset === "90d" ? 90 : 180
  return { from: daysBefore(to, days - 1), to }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value)
  return /[",;\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
}

/** % change; null when there is nothing to compare with. */
function change(current: number, previous: number): number | null {
  if (previous === 0) return null
  return ((current - previous) / previous) * 100
}

export function VisitorsDataDashboard({ entries }: { entries: VisitorEntryRow[] }) {
  const t = useTranslations("Panel.visitors")
  const td = useTranslations("Panel.visitors.data")
  const locale = useLocale()
  const today = bogotaToday()

  const [preset, setPreset] = useState<DateSelection>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [activity, setActivity] = useState<"all" | VisitorActivity>("all")
  const [climbed, setClimbed] = useState<ClimbedFilter>("all")
  const [monthlyMetric, setMonthlyMetric] = useState<MonthlyMetric>("visitors")

  const analytics = useMemo(
    () =>
      computeVisitorAnalytics(
        entries,
        { dateFrom: dateFrom || undefined, dateTo: dateTo || undefined, activity, climbed },
        today,
      ),
    [entries, dateFrom, dateTo, activity, climbed, today],
  )
  const { summary } = analytics

  const hasFilters = Boolean(dateFrom) || Boolean(dateTo) || activity !== "all" || climbed !== "all"

  function choosePreset(next: DatePreset) {
    setPreset(next)
    const { from, to } = presetDates(next)
    setDateFrom(from)
    setDateTo(to)
  }

  function chooseDates(from: string, to: string) {
    setPreset(from || to ? "custom" : "all")
    setDateFrom(from)
    setDateTo(to)
  }

  function resetFilters() {
    choosePreset("all")
    setActivity("all")
    setClimbed("all")
  }

  const number = useMemo(
    () => new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CO", { maximumFractionDigits: 1 }),
    [locale],
  )

  const weekdayLabels = useMemo(() => {
    // 2026-11-30 is a Monday; Mon..Sun in UTC so the names follow the locale.
    const fmt = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CO", { weekday: "short", timeZone: "UTC" })
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2026, 10, 30 + i))))
  }, [locale])

  const monthlyData = useMemo(
    () =>
      analytics.monthlySeries.map((month) => ({
        label: formatMonthLabel(month.month, locale),
        climbing: monthlyMetric === "visitors" ? month.climbingVisitors : month.climbingRevenue,
        boulder: monthlyMetric === "visitors" ? month.boulderVisitors : month.boulderRevenue,
        camping: monthlyMetric === "visitors" ? month.campingVisitors : month.campingRevenue,
        campersClimbPct:
          month.campingVisitors > 0 ? Math.round((month.campersWhoClimbed / month.campingVisitors) * 100) : null,
      })),
    [analytics.monthlySeries, locale, monthlyMetric],
  )

  const weekdayData = analytics.byWeekday.map((day) => ({
    day: weekdayLabels[day.dayIndex] ?? String(day.dayIndex),
    climbing: day.climbingVisitors,
    boulder: day.boulderVisitors,
    camping: day.campingVisitors,
  }))

  const hourData = analytics.byHour.map((hour) => ({
    hour: `${String(hour.hour).padStart(2, "0")}:00`,
    visitors: hour.visitors,
  }))

  const nightsData = analytics.nightsDistribution.map((bucket) => ({
    label: td("charts.nightsBucket", { bucket: bucket.bucket }),
    groups: bucket.groups,
  }))

  const groupData = analytics.groupSizes.map((bucket) => ({
    label: td("charts.groupBucket", { bucket: bucket.bucket }),
    groups: bucket.groups,
  }))

  const activityConfig: ChartConfig = {
    climbing: { label: t("activity.escalada"), color: CLIMBING_COLOR },
    boulder: { label: t("activity.boulder"), color: BOULDER_COLOR },
    camping: { label: t("activity.camping"), color: CAMPING_COLOR },
  }
  const pctConfig: ChartConfig = {
    campersClimbPct: { label: td("charts.campersClimbPctLabel"), color: CAMPING_COLOR },
  }
  const visitorsConfig: ChartConfig = {
    visitors: { label: td("charts.visitorsLabel"), color: CLIMBING_COLOR },
  }
  const groupsConfig: ChartConfig = {
    groups: { label: td("charts.groupsLabel"), color: CLIMBING_COLOR },
  }

  const peakHour = [...analytics.byHour].sort((a, b) => b.visitors - a.visitors)[0]
  const busiestWeekday = [...analytics.byWeekday].sort((a, b) => b.avgVisitorsPerDay - a.avgVisitorsPerDay)[0]
  const isEmpty = summary.entries === 0

  function exportCsv() {
    const headers = [
      td("csv.date"),
      td("csv.time"),
      td("csv.kind"),
      td("csv.people"),
      td("csv.climbers"),
      td("csv.nights"),
      td("csv.departure"),
      td("csv.unitPrice"),
      td("csv.expected"),
      td("csv.paid"),
      td("csv.difference"),
      td("csv.registeredBy"),
      td("csv.notes"),
    ]
    // Excel in Spanish splits columns by ";".
    const separator = locale === "en" ? "," : ";"
    const rows = [...analytics.filteredEntries]
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.entryTime.localeCompare(b.entryTime))
      .map((entry) => [
        entry.entryDate,
        entry.entryTime,
        t(`kind.${visitorKind(entry)}`),
        entry.people,
        entry.climbers,
        entry.nights,
        entry.departureDate ?? "",
        entry.unitPrice,
        entry.expectedTotal,
        entry.amountPaid,
        entry.amountPaid - entry.expectedTotal,
        entry.registeredByName ?? "",
        entry.notes,
      ])
    const csv = [headers, ...rows].map((line) => line.map(escapeCsvCell).join(separator)).join("\r\n")
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `ingresos-visitantes-${today}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base text-forest">{td("filters.title")}</CardTitle>
              <CardDescription>{td("filters.subtitle")}</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {hasFilters && (
                <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="gap-1.5">
                  <RotateCcw className="h-3.5 w-3.5" />
                  {td("filters.reset")}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={exportCsv}
                disabled={isEmpty}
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
                onClick={() => choosePreset(key)}
                className={preset === key ? "bg-forest text-white hover:bg-forest/90" : ""}
              >
                {td(`presets.${key}`)}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="vd-from">{td("filters.dateFrom")}</Label>
              <Input id="vd-from" type="date" value={dateFrom} onChange={(e) => chooseDates(e.target.value, dateTo)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vd-to">{td("filters.dateTo")}</Label>
              <Input id="vd-to" type="date" value={dateTo} onChange={(e) => chooseDates(dateFrom, e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vd-activity">{td("filters.activity")}</Label>
              <Select value={activity} onValueChange={(value) => setActivity(value as "all" | VisitorActivity)}>
                <SelectTrigger id="vd-activity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{td("filters.allActivities")}</SelectItem>
                  <SelectItem value="escalada">{t("kind.soloClimbing")}</SelectItem>
                  <SelectItem value="boulder">{t("activity.boulder")}</SelectItem>
                  <SelectItem value="camping">{t("activity.camping")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vd-climbed">{td("filters.climbed")}</Label>
              <Select value={climbed} onValueChange={(value) => setClimbed(value as ClimbedFilter)}>
                <SelectTrigger id="vd-climbed">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{td("filters.climbedAll")}</SelectItem>
                  <SelectItem value="yes">{td("filters.climbedYes")}</SelectItem>
                  <SelectItem value="no">{td("filters.climbedNo")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── KPIs ────────────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          title={td("kpis.visitors")}
          value={String(summary.visitors)}
          detail={td("kpis.visitorsDetail", {
            entries: summary.entries,
            avg: summary.avgGroupSize == null ? "—" : number.format(summary.avgGroupSize),
          })}
        />
        <Kpi
          title={td("kpis.revenue")}
          value={formatCop(summary.revenue)}
          detail={
            summary.avgRevenuePerVisitor == null
              ? td("noData")
              : td("kpis.revenueDetail", { avg: formatCop(Math.round(summary.avgRevenuePerVisitor)) })
          }
        />
        <Kpi
          title={td("kpis.campersClimb")}
          value={summary.campersClimbPct == null ? "—" : `${Math.round(summary.campersClimbPct)}%`}
          detail={td("kpis.campersClimbDetail", {
            climbed: summary.campersWhoClimbed,
            campers: summary.campingVisitors,
          })}
        />
        <Kpi
          title={td("kpis.personNights")}
          value={String(summary.personNights)}
          detail={
            summary.avgNights == null
              ? td("kpis.noCamping")
              : td("kpis.personNightsDetail", {
                stays: summary.campingStays,
                avg: number.format(summary.avgNights),
              })
          }
        />
      </div>

      {/* ── Mix: climbing only / camping + climbing / camping only ─────── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{td("mix.title")}</CardTitle>
          <CardDescription>{td("mix.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {summary.visitors === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{td("noData")}</p>
          ) : (
            <>
              <div className="flex h-8 w-full overflow-hidden rounded-lg" role="img" aria-label={td("mix.title")}>
                {analytics.mix
                  .filter((part) => part.people > 0)
                  .map((part) => (
                    <div
                      key={part.key}
                      style={{ width: `${part.pct}%`, backgroundColor: KIND_COLORS[part.key] }}
                      title={`${t(`kind.${part.key}`)}: ${Math.round(part.pct)}%`}
                    />
                  ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {analytics.mix.map((part) => (
                  <div key={part.key} className="flex items-start gap-2">
                    <span
                      className="mt-1 h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: KIND_COLORS[part.key] }}
                    />
                    <div>
                      <p className="text-sm font-medium text-foreground">{t(`kind.${part.key}`)}</p>
                      <p className="text-xs text-muted-foreground">
                        {td("mix.people", { count: part.people, pct: Math.round(part.pct) })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 border-t border-border/60 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <p>
                  <span className="text-muted-foreground">{td("mix.totalClimbers")} </span>
                  <span className="font-semibold text-forest">{summary.totalClimbers}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">{td("mix.climbingRevenue")} </span>
                  <span className="font-semibold text-forest">{formatCop(summary.climbingRevenue)}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">{td("mix.boulderRevenue")} </span>
                  <span className="font-semibold text-forest">{formatCop(summary.boulderRevenue)}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">{td("mix.campingRevenue")} </span>
                  <span className="font-semibold text-forest">{formatCop(summary.campingRevenue)}</span>
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* ── Comparison and insights ─────────────────────────────────────── */}
      {analytics.monthComparison && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {td("comparison.title", { month: formatMonthLabel(analytics.monthComparison.month, locale) })}
            </CardTitle>
            <CardDescription>{td("comparison.description")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <ComparisonColumn
              label={formatMonthLabel(analytics.monthComparison.month, locale)}
              totals={analytics.monthComparison.current}
              highlight
            />
            <ComparisonColumn
              label={td("comparison.previousMonth", {
                month: formatMonthLabel(analytics.monthComparison.previousMonth.month, locale),
              })}
              totals={analytics.monthComparison.previousMonth}
              current={analytics.monthComparison.current}
            />
            <ComparisonColumn
              label={td("comparison.lastYear", {
                month: formatMonthLabel(analytics.monthComparison.sameMonthLastYear.month, locale),
              })}
              totals={analytics.monthComparison.sameMonthLastYear}
              current={analytics.monthComparison.current}
            />
          </CardContent>
        </Card>
      )}

      {!isEmpty && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Insight
            icon={<TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-forest" />}
            title={td("insights.bestMonth")}
            value={analytics.bestMonth ? formatMonthLabel(analytics.bestMonth.month, locale) : "—"}
            detail={
              analytics.bestMonth
                ? td("insights.monthDetail", {
                  visitors: analytics.bestMonth.visitors,
                  revenue: formatCop(analytics.bestMonth.revenue),
                })
                : td("noData")
            }
            className="border-forest/30 bg-forest/5"
          />
          <Insight
            icon={<TrendingDown className="mt-0.5 h-5 w-5 shrink-0 text-orange-dark" />}
            title={td("insights.weakestMonth")}
            value={analytics.weakestMonth ? formatMonthLabel(analytics.weakestMonth.month, locale) : "—"}
            detail={
              analytics.weakestMonth
                ? td("insights.monthDetail", {
                  visitors: analytics.weakestMonth.visitors,
                  revenue: formatCop(analytics.weakestMonth.revenue),
                })
                : td("insights.needTwoMonths")
            }
            className="border-orange/30 bg-orange/5"
          />
          <Insight
            icon={<CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-forest" />}
            title={td("insights.busiestDay")}
            value={analytics.busiestDay ? formatIsoDate(analytics.busiestDay.date) : "—"}
            detail={
              analytics.busiestDay
                ? td("insights.busiestDayDetail", {
                  visitors: analytics.busiestDay.visitors,
                  avg: summary.avgVisitorsPerDay == null ? "—" : number.format(summary.avgVisitorsPerDay),
                })
                : td("noData")
            }
          />
          <Insight
            icon={<ArrowDownRight className="mt-0.5 h-5 w-5 shrink-0 text-orange-dark" />}
            title={td("insights.discounts")}
            value={formatCop(summary.discountTotal)}
            detail={td("insights.discountsDetail", {
              count: summary.discountedEntries,
              expected: formatCop(summary.expectedRevenue),
            })}
          />
        </div>
      )}

      {/* ── Charts ──────────────────────────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">{td("charts.monthlyTitle")}</CardTitle>
                <CardDescription>{td("charts.monthlyDesc")}</CardDescription>
              </div>
              <div className="flex rounded-lg border border-border/60 p-0.5 text-xs">
                {(["visitors", "revenue"] as const).map((metric) => (
                  <button
                    key={metric}
                    type="button"
                    onClick={() => setMonthlyMetric(metric)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${monthlyMetric === metric
                      ? "bg-forest text-white"
                      : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    {metric === "visitors" ? td("charts.visitorsLabel") : td("charts.revenueLabel")}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {monthlyData.length === 0 ? (
              <EmptyChart />
            ) : (
              <ChartContainer config={activityConfig} className="h-72 w-full">
                <BarChart data={monthlyData}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    width={monthlyMetric === "revenue" ? 64 : 32}
                    tickFormatter={(v) =>
                      monthlyMetric === "revenue" ? `${Math.round(Number(v) / 1000)}k` : String(v)
                    }
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Legend />
                  <Bar dataKey="climbing" stackId="a" fill={CLIMBING_COLOR} />
                  <Bar dataKey="boulder" stackId="a" fill={BOULDER_COLOR} />
                  <Bar dataKey="camping" stackId="a" fill={CAMPING_COLOR} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <ChartCard title={td("charts.campersClimbTitle")} description={td("charts.campersClimbDesc")}>
          {monthlyData.every((month) => month.campersClimbPct == null) ? (
            <EmptyChart />
          ) : (
            <ChartContainer config={pctConfig} className="h-64 w-full">
              <LineChart data={monthlyData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} width={36} tickFormatter={(v) => `${v}%`} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line
                  type="monotone"
                  dataKey="campersClimbPct"
                  stroke={CAMPING_COLOR}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  connectNulls
                />
              </LineChart>
            </ChartContainer>
          )}
        </ChartCard>

        <ChartCard
          title={td("charts.weekdayTitle")}
          description={
            busiestWeekday && busiestWeekday.visitors > 0
              ? td("charts.weekdayDesc", {
                day: weekdayLabels[busiestWeekday.dayIndex] ?? "",
                avg: number.format(busiestWeekday.avgVisitorsPerDay),
              })
              : td("charts.weekdayDescEmpty")
          }
        >
          {isEmpty ? (
            <EmptyChart />
          ) : (
            <ChartContainer config={activityConfig} className="h-64 w-full">
              <BarChart data={weekdayData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="climbing" stackId="a" fill={CLIMBING_COLOR} />
                <Bar dataKey="boulder" stackId="a" fill={BOULDER_COLOR} />
                <Bar dataKey="camping" stackId="a" fill={CAMPING_COLOR} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ChartContainer>
          )}
        </ChartCard>

        <ChartCard
          title={td("charts.hourTitle")}
          description={
            peakHour && peakHour.visitors > 0
              ? td("charts.hourDesc", { hour: `${String(peakHour.hour).padStart(2, "0")}:00` })
              : td("charts.hourDescEmpty")
          }
        >
          {!peakHour || peakHour.visitors === 0 ? (
            <EmptyChart />
          ) : (
            <ChartContainer config={visitorsConfig} className="h-64 w-full">
              <BarChart data={hourData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="hour" tickLine={false} axisLine={false} interval={1} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="visitors" fill={CLIMBING_COLOR} radius={4} />
              </BarChart>
            </ChartContainer>
          )}
        </ChartCard>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{td("dayType.title")}</CardTitle>
            <CardDescription>{td("dayType.description")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {(["weekday", "weekendOrHoliday"] as const).map((key) => {
              const stat = analytics.dayType[key]
              return (
                <div key={key} className="rounded-lg border border-border/60 p-4">
                  <p className="text-sm font-medium text-muted-foreground">{td(`dayType.${key}`)}</p>
                  <p className="mt-1 text-2xl font-bold text-forest">
                    {stat.days > 0 ? number.format(stat.avgVisitorsPerDay) : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {td("dayType.detail", {
                      days: stat.days,
                      visitors: stat.visitors,
                      revenue: formatCop(stat.revenue),
                    })}
                  </p>
                </div>
              )
            })}
          </CardContent>
        </Card>

        <ChartCard title={td("charts.nightsTitle")} description={td("charts.nightsDesc")}>
          {summary.campingStays === 0 ? (
            <EmptyChart />
          ) : (
            <ChartContainer config={groupsConfig} className="h-64 w-full">
              <BarChart data={nightsData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="groups" fill={CAMPING_COLOR} radius={4} />
              </BarChart>
            </ChartContainer>
          )}
        </ChartCard>

        <ChartCard title={td("charts.groupTitle")} description={td("charts.groupDesc")}>
          {isEmpty ? (
            <EmptyChart />
          ) : (
            <ChartContainer config={groupsConfig} className="h-64 w-full">
              <BarChart data={groupData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="groups" fill={CLIMBING_COLOR} radius={4} />
              </BarChart>
            </ChartContainer>
          )}
        </ChartCard>
      </div>
    </div>
  )
}

function Kpi({ title, value, detail }: { title: string; value: string; detail: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-bold text-forest">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  )
}

function Insight({
  icon,
  title,
  value,
  detail,
  className,
}: {
  icon: React.ReactNode
  title: string
  value: string
  detail: string
  className?: string
}) {
  return (
    <Card className={className}>
      <CardContent className="flex items-start gap-3 pt-6">
        {icon}
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
          <p className="text-lg font-semibold text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function ChartCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function EmptyChart() {
  const td = useTranslations("Panel.visitors.data")
  return <p className="py-12 text-center text-sm text-muted-foreground">{td("noData")}</p>
}

function ComparisonColumn({
  label,
  totals,
  current,
  highlight = false,
}: {
  label: string
  totals: PeriodTotals
  /** When given, shows how the reference month changed against this one. */
  current?: PeriodTotals
  highlight?: boolean
}) {
  const td = useTranslations("Panel.visitors.data")
  const visitorsChange = current ? change(current.visitors, totals.visitors) : null
  const revenueChange = current ? change(current.revenue, totals.revenue) : null

  return (
    <div className={`rounded-lg border p-4 ${highlight ? "border-forest/40 bg-forest/5" : "border-border/60"}`}>
      <p className="text-sm font-medium capitalize text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold text-forest">{td("comparison.visitors", { count: totals.visitors })}</p>
      <p className="text-sm text-foreground">{formatCop(totals.revenue)}</p>
      {current && (
        <div className="mt-2 space-y-0.5 text-xs">
          <ChangeLine label={td("comparison.visitorsChange")} value={visitorsChange} />
          <ChangeLine label={td("comparison.revenueChange")} value={revenueChange} />
        </div>
      )}
    </div>
  )
}

function ChangeLine({ label, value }: { label: string; value: number | null }) {
  const td = useTranslations("Panel.visitors.data")
  if (value == null) {
    return (
      <p className="flex items-center gap-1 text-muted-foreground">
        <Minus className="h-3 w-3" />
        {label}: {td("comparison.noBase")}
      </p>
    )
  }
  const up = value >= 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <p className={`flex items-center gap-1 ${up ? "text-forest" : "text-orange-dark"}`}>
      <Icon className="h-3 w-3" />
      {label}: {up ? "+" : ""}
      {Math.round(value)}%
    </p>
  )
}
