"use client"

import { useMemo, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { CalendarDays, Loader2, Mountain, MountainSnow, Pencil, Plus, RotateCcw, Tent, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useRouter } from "@/i18n/navigation"
import { runAction } from "@/lib/client/run-action"
import { bogotaToday } from "@/lib/date"
import { isWeekendOrHoliday } from "@/lib/colombia-holidays"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { VisitorsDataDashboard } from "@/components/admin/visitors-data-dashboard"
import {
  createVisitorEntryAction,
  deleteVisitorEntryAction,
  updateVisitorEntryAction,
} from "@/lib/ingresos/actions"
import { campingNow } from "@/lib/ingresos/analytics"
import {
  bogotaNowTime,
  formatCop,
  formatIsoDate,
  formatLongDate,
  visitorKind,
  type VisitorKind,
} from "@/lib/ingresos/format"
import { addNights, calcVisitorTotal, countNights, unitPriceFor } from "@/lib/ingresos/pricing"
import { VISITOR_ACTIVITIES, VISITOR_LIMITS, type VisitorActivity, type VisitorEntryRow } from "@/lib/ingresos/types"

type Prices = { climbing: number; camping: number }

type Props = {
  entries: VisitorEntryRow[]
  /** Tariffs in force (site_settings); the server recalculates them anyway. */
  prices: Prices
  /** Only the admin deletes entries; staff registers and edits. */
  canDelete: boolean
}

export function AdminVisitorsPanel({ entries, prices, canDelete }: Props) {
  const t = useTranslations("Panel.visitors")

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-forest">{t("title")}</h2>
        <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
      </div>

      <Tabs defaultValue="register">
        <TabsList>
          <TabsTrigger value="register">{t("tabs.register")}</TabsTrigger>
          <TabsTrigger value="history">{t("tabs.history")}</TabsTrigger>
          <TabsTrigger value="data">{t("tabs.data")}</TabsTrigger>
        </TabsList>

        <TabsContent value="register" className="mt-6">
          <RegisterTab entries={entries} prices={prices} canDelete={canDelete} />
        </TabsContent>

        <TabsContent value="history" className="mt-6">
          <HistoryTab entries={entries} prices={prices} canDelete={canDelete} />
        </TabsContent>

        <TabsContent value="data" className="mt-6">
          <VisitorsDataDashboard entries={entries} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ── Shared pieces ─────────────────────────────────────────────────────────────

const KIND_BADGE: Record<VisitorKind, string> = {
  soloClimbing: "border-transparent bg-forest text-white",
  boulder: "border-transparent bg-[#5b7fa6] text-white",
  campingAndClimbing: "border-transparent bg-orange text-white",
  campingOnly: "border-transparent bg-beige text-forest",
}

function KindBadge({ entry }: { entry: VisitorEntryRow }) {
  const t = useTranslations("Panel.visitors")
  const kind = visitorKind(entry)
  return <Badge className={KIND_BADGE[kind]}>{t(`kind.${kind}`)}</Badge>
}

/** Edit/delete state shared by the tabs that list entries. */
function useEntryDialogs() {
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [editEntry, setEditEntry] = useState<VisitorEntryRow | null>(null)
  const [deleteEntry, setDeleteEntry] = useState<VisitorEntryRow | null>(null)
  return { router, createOpen, setCreateOpen, editEntry, setEditEntry, deleteEntry, setDeleteEntry }
}

function EntryDialogs({
  dialogs,
  prices,
}: {
  dialogs: ReturnType<typeof useEntryDialogs>
  prices: Prices
}) {
  const { router, createOpen, setCreateOpen, editEntry, setEditEntry, deleteEntry, setDeleteEntry } = dialogs
  return (
    <>
      {/* Mounted only while open, so each new entry starts from today. */}
      {createOpen && (
        <EntryFormDialog
          prices={prices}
          open={createOpen}
          onOpenChange={setCreateOpen}
          onSaved={() => {
            setCreateOpen(false)
            router.refresh()
          }}
        />
      )}
      {editEntry && (
        <EntryFormDialog
          entry={editEntry}
          prices={prices}
          open={!!editEntry}
          onOpenChange={(open) => {
            if (!open) setEditEntry(null)
          }}
          onSaved={() => {
            setEditEntry(null)
            router.refresh()
          }}
        />
      )}
      {deleteEntry && (
        <DeleteEntryDialog
          entry={deleteEntry}
          open={!!deleteEntry}
          onOpenChange={(open) => {
            if (!open) setDeleteEntry(null)
          }}
          onDeleted={() => {
            setDeleteEntry(null)
            router.refresh()
          }}
        />
      )}
    </>
  )
}

function EntryRow({
  entry,
  canDelete,
  onEdit,
  onDelete,
}: {
  entry: VisitorEntryRow
  canDelete: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const t = useTranslations("Panel.visitors")
  const difference = entry.amountPaid - entry.expectedTotal

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/60 p-4">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {entry.entryTime && <span className="font-mono text-sm text-muted-foreground">{entry.entryTime}</span>}
          <KindBadge entry={entry} />
          <span className="font-medium text-foreground">{t("row.people", { count: entry.people })}</span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {entry.activity === "camping" ? (
            <>
              <span>
                {t("row.nightsUntil", { count: entry.nights, date: formatIsoDate(entry.departureDate) })}
              </span>
              <span>
                {entry.climbers > 0
                  ? t("row.climbedOf", { climbers: entry.climbers, people: entry.people })
                  : t("row.nobodyClimbed")}
              </span>
            </>
          ) : (
            <span>{t("row.oneDay")}</span>
          )}
          {entry.registeredByName && <span>{t("row.registeredBy", { name: entry.registeredByName })}</span>}
        </div>
        {entry.notes && <p className="text-sm text-foreground/80">{entry.notes}</p>}
      </div>

      <div className="ml-auto flex items-start gap-2">
        <div className="text-right">
          <p className="font-semibold text-forest">{formatCop(entry.amountPaid)}</p>
          {difference !== 0 && (
            <p className={`text-xs ${difference < 0 ? "text-orange-dark" : "text-muted-foreground"}`}>
              {difference < 0
                ? t("row.discount", { amount: formatCop(-difference) })
                : t("row.surplus", { amount: formatCop(difference) })}
            </p>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onEdit} aria-label={t("row.edit")}>
          <Pencil className="h-4 w-4" />
        </Button>
        {canDelete && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDelete}
            aria-label={t("row.delete")}
            className="text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  )
}

// ── Register tab (today) ──────────────────────────────────────────────────────

function RegisterTab({ entries, prices, canDelete }: Props) {
  const t = useTranslations("Panel.visitors")
  const dialogs = useEntryDialogs()
  const today = bogotaToday()

  const todayEntries = useMemo(() => entries.filter((entry) => entry.entryDate === today), [entries, today])
  const camping = useMemo(
    () =>
      campingNow(entries, today).sort((a, b) => (a.departureDate ?? "").localeCompare(b.departureDate ?? "")),
    [entries, today],
  )
  const todayPeople = todayEntries.reduce((sum, entry) => sum + entry.people, 0)
  const todayRevenue = todayEntries.reduce((sum, entry) => sum + entry.amountPaid, 0)
  const campingPeople = camping.reduce((sum, entry) => sum + entry.people, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Numbers only: this tab is rendered on the server too (section 22.12). */}
        <p className="text-sm text-muted-foreground">{t("register.today", { date: formatIsoDate(today) })}</p>
        <Button
          type="button"
          onClick={() => dialogs.setCreateOpen(true)}
          className="gap-2 bg-forest text-white hover:bg-forest/90"
        >
          <Plus className="h-4 w-4" />
          {t("register.addEntry")}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("register.todayVisitors")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-forest">{todayPeople}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("register.groups", { count: todayEntries.length })}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("register.todayRevenue")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-forest">{formatCop(todayRevenue)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("register.campingNow")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-forest">{campingPeople}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("register.groups", { count: camping.length })}</p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h3 className="text-base font-semibold text-forest">{t("register.todayTitle")}</h3>
        {todayEntries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
            {t("register.noEntriesToday")}
          </p>
        ) : (
          todayEntries.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              canDelete={canDelete}
              onEdit={() => dialogs.setEditEntry(entry)}
              onDelete={() => dialogs.setDeleteEntry(entry)}
            />
          ))
        )}
      </section>

      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-base font-semibold text-forest">
          <Tent className="h-4 w-4" />
          {t("register.campingNowTitle")}
        </h3>
        {camping.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
            {t("register.campingNowEmpty")}
          </p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
            {camping.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="flex items-center gap-2">
                  <KindBadge entry={entry} />
                  {t("row.people", { count: entry.people })}
                </span>
                <span className="text-muted-foreground">
                  {t("register.campingNowRow", {
                    from: formatIsoDate(entry.entryDate),
                    to: formatIsoDate(entry.departureDate),
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <EntryDialogs dialogs={dialogs} prices={prices} />
    </div>
  )
}

// ── History tab (grouped by day) ──────────────────────────────────────────────

const DAYS_PER_PAGE = 20

function HistoryTab({ entries, prices, canDelete }: Props) {
  const t = useTranslations("Panel.visitors")
  const locale = useLocale()
  const dialogs = useEntryDialogs()
  const [activity, setActivity] = useState<"all" | VisitorActivity>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [visibleDays, setVisibleDays] = useState(DAYS_PER_PAGE)

  const days = useMemo(() => {
    const groups = new Map<string, VisitorEntryRow[]>()
    for (const entry of entries) {
      if (activity !== "all" && entry.activity !== activity) continue
      if (dateFrom && entry.entryDate < dateFrom) continue
      if (dateTo && entry.entryDate > dateTo) continue
      const list = groups.get(entry.entryDate) ?? []
      list.push(entry)
      groups.set(entry.entryDate, list)
    }
    // Entries come newest first; inside a day, show them by arrival time.
    return [...groups.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, list]) => ({
        date,
        entries: [...list].sort((a, b) => a.entryTime.localeCompare(b.entryTime)),
        people: list.reduce((sum, entry) => sum + entry.people, 0),
        revenue: list.reduce((sum, entry) => sum + entry.amountPaid, 0),
      }))
  }, [entries, activity, dateFrom, dateTo])

  const hasFilters = activity !== "all" || Boolean(dateFrom) || Boolean(dateTo)

  function resetFilters() {
    setActivity("all")
    setDateFrom("")
    setDateTo("")
    setVisibleDays(DAYS_PER_PAGE)
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-border/60 p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="vh-activity">{t("history.activity")}</Label>
          <Select
            value={activity}
            onValueChange={(value) => {
              setActivity(value as "all" | VisitorActivity)
              setVisibleDays(DAYS_PER_PAGE)
            }}
          >
            <SelectTrigger id="vh-activity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("history.allActivities")}</SelectItem>
              <SelectItem value="escalada">{t("activity.escalada")}</SelectItem>
              <SelectItem value="boulder">{t("activity.boulder")}</SelectItem>
              <SelectItem value="camping">{t("activity.camping")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vh-from">{t("history.dateFrom")}</Label>
          <Input id="vh-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vh-to">{t("history.dateTo")}</Label>
          <Input id="vh-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <Button
          type="button"
          variant="ghost"
          onClick={resetFilters}
          disabled={!hasFilters}
          className="gap-1.5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t("history.reset")}
        </Button>
      </div>

      {days.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
          {entries.length === 0 ? t("history.emptyAll") : t("history.empty")}
        </p>
      ) : (
        <div className="space-y-6">
          {days.slice(0, visibleDays).map((day) => (
            <section key={day.date} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-forest" />
                  <h3 className="text-sm font-semibold capitalize text-forest">{formatLongDate(day.date, locale)}</h3>
                  {isWeekendOrHoliday(day.date) && (
                    <Badge variant="outline" className="text-xs">
                      {t("history.weekendOrHoliday")}
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("history.dayTotals", { people: day.people, revenue: formatCop(day.revenue) })}
                </p>
              </div>
              {day.entries.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  canDelete={canDelete}
                  onEdit={() => dialogs.setEditEntry(entry)}
                  onDelete={() => dialogs.setDeleteEntry(entry)}
                />
              ))}
            </section>
          ))}
          {days.length > visibleDays && (
            <div className="flex justify-center">
              <Button type="button" variant="outline" onClick={() => setVisibleDays((n) => n + DAYS_PER_PAGE)}>
                {t("history.showMore", { count: days.length - visibleDays })}
              </Button>
            </div>
          )}
        </div>
      )}

      <EntryDialogs dialogs={dialogs} prices={prices} />
    </div>
  )
}

// ── Create / edit form ────────────────────────────────────────────────────────

function EntryFormDialog({
  entry,
  prices,
  open,
  onOpenChange,
  onSaved,
}: {
  entry?: VisitorEntryRow
  prices: Prices
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useTranslations("Panel.visitors")
  const today = bogotaToday()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const [activity, setActivity] = useState<VisitorActivity>(entry?.activity ?? "escalada")
  const [people, setPeople] = useState(String(entry?.people ?? 1))
  const [entryDate, setEntryDate] = useState(entry?.entryDate ?? today)
  const [entryTime, setEntryTime] = useState(entry?.entryTime ?? bogotaNowTime())
  const [departureDate, setDepartureDate] = useState(
    entry?.departureDate ?? addNights(entry?.entryDate ?? today, 1),
  )
  // Unticked by default: whoever registers marks it only when the group climbed.
  const [climbed, setClimbed] = useState(entry ? entry.activity === "camping" && entry.climbers > 0 : false)
  const [climbers, setClimbers] = useState(String(entry && entry.climbers > 0 ? entry.climbers : (entry?.people ?? 1)))
  // Untouched = paid what the tariff says; the field follows the calculated total.
  const [amountTouched, setAmountTouched] = useState(entry ? entry.amountPaid !== entry.expectedTotal : false)
  const [amountPaid, setAmountPaid] = useState(entry ? String(entry.amountPaid) : "")
  const [notes, setNotes] = useState(entry?.notes ?? "")

  // Imported entries have no arrival time: editing them does not require one.
  const timeUnknown = entry?.entryTime === ""
  const peopleCount = Number.parseInt(people, 10) || 0
  const climbersCount = Number.parseInt(climbers, 10) || 0
  const nights = activity === "camping" ? countNights(entryDate, departureDate) : 0
  // An edited entry keeps the tariff of the day it was registered.
  const unitPrice = entry && entry.activity === activity ? entry.unitPrice : unitPriceFor(activity, prices)
  const expectedTotal = calcVisitorTotal({ activity, people: peopleCount, nights, unitPrice })
  const paid = amountTouched ? Number.parseInt(amountPaid, 10) || 0 : expectedTotal
  const difference = paid - expectedTotal

  function changeEntryDate(value: string) {
    // Keep the same number of nights (at least one) when the arrival day moves.
    const kept = countNights(entryDate, departureDate)
    if (value) setDepartureDate(addNights(value, kept >= 1 ? kept : 1))
    setEntryDate(value)
  }

  function changePeople(value: string) {
    // "All climbed" stays true when the group grows.
    if (climbed && climbersCount === peopleCount) setClimbers(value)
    setPeople(value)
  }

  function validate(): string | null {
    if (peopleCount < 1 || peopleCount > VISITOR_LIMITS.maxPeople) return t("errors.validation")
    if (!entryDate || entryDate > today) return t("errors.future_date")
    if (!/^\d{2}:\d{2}$/.test(entryTime) && !(timeUnknown && !entryTime)) return t("errors.validation")
    if (activity === "camping") {
      if (nights < 1) return t("errors.departure_before_entry")
      if (nights > VISITOR_LIMITS.maxNights) return t("errors.too_many_nights")
      if (climbed && (climbersCount < 1 || climbersCount > peopleCount)) return t("errors.climbers_exceed")
    }
    if (amountTouched && (!/^\d+$/.test(amountPaid.trim()) || paid > VISITOR_LIMITS.maxAmount)) {
      return t("errors.amount")
    }
    return null
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = validate()
    setError(problem)
    if (problem) return

    const input = {
      activity,
      people: peopleCount,
      climbers: activity !== "camping" ? peopleCount : climbed ? climbersCount : 0,
      entryDate,
      entryTime,
      departureDate: activity === "camping" ? departureDate : null,
      amountPaid: amountTouched ? paid : null,
      notes: notes.trim(),
    }

    startTransition(async () => {
      const result = await runAction(() =>
        entry ? updateVisitorEntryAction(entry.id, input) : createVisitorEntryAction(input),
      )
      if (!result.ok) {
        setError(t(`errors.${result.error}`))
        return
      }
      toast.success(entry ? t("updateSuccess") : t("createSuccess"))
      onSaved()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!isPending) onOpenChange(o) }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{entry ? t("form.editTitle") : t("form.createTitle")}</DialogTitle>
          <DialogDescription>{t("form.description")}</DialogDescription>
        </DialogHeader>

        <form id="visitor-entry-form" onSubmit={onSubmit} className="flex flex-col gap-4 py-2">
          <fieldset className="grid grid-cols-3 gap-2">
            <legend className="mb-2 text-sm font-medium">{t("form.activity")}</legend>
            {VISITOR_ACTIVITIES.map((value) => {
              const Icon = value === "escalada" ? Mountain : value === "boulder" ? MountainSnow : Tent
              const selected = activity === value
              return (
                <label
                  key={value}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50 ${selected
                    ? "border-forest bg-forest text-white"
                    : "border-border/60 text-muted-foreground hover:bg-beige/60"
                    }`}
                >
                  <input
                    type="radio"
                    name="activity"
                    value={value}
                    checked={selected}
                    onChange={() => setActivity(value)}
                    className="sr-only"
                  />
                  <Icon className="h-4 w-4" />
                  {value === "escalada" ? t("form.onlyClimbing") : t(`activity.${value}`)}
                </label>
              )
            })}
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ve-people">{t("form.people")}</Label>
              <Input
                id="ve-people"
                type="number"
                inputMode="numeric"
                min={1}
                max={VISITOR_LIMITS.maxPeople}
                required
                value={people}
                onChange={(e) => changePeople(e.target.value)}
                className="h-10"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ve-date">{t("form.entryDate")}</Label>
              <Input
                id="ve-date"
                type="date"
                required
                max={today}
                value={entryDate}
                onChange={(e) => changeEntryDate(e.target.value)}
                className="h-10"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ve-time">{t("form.entryTime")}</Label>
              <Input
                id="ve-time"
                type="time"
                required={!timeUnknown}
                value={entryTime}
                onChange={(e) => setEntryTime(e.target.value)}
                className="h-10"
              />
            </div>
          </div>

          {activity === "camping" && (
            <div className="space-y-3 rounded-lg border border-border/60 bg-beige/20 p-3">
              <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ve-departure">{t("form.departureDate")}</Label>
                  <Input
                    id="ve-departure"
                    type="date"
                    required
                    min={entryDate ? addNights(entryDate, 1) : undefined}
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    className="h-10"
                  />
                </div>
                <p className="pb-2 text-sm font-medium text-forest" aria-live="polite">
                  {nights >= 1 ? t("form.nights", { count: nights }) : t("errors.departure_before_entry")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={climbed}
                    onCheckedChange={(checked) => {
                      setClimbed(checked === true)
                      // Proposes the whole group; lower it when only some climbed.
                      if (checked === true) setClimbers(String(Math.max(1, peopleCount)))
                    }}
                  />
                  {t("form.climbed")}
                </label>
                {climbed && (
                  <div className="flex items-center gap-2 text-sm">
                    <Label htmlFor="ve-climbers" className="font-normal text-muted-foreground">
                      {t("form.climbersCount")}
                    </Label>
                    <Input
                      id="ve-climbers"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={Math.max(1, peopleCount)}
                      value={climbers}
                      onChange={(e) => setClimbers(e.target.value)}
                      className="h-9 w-20"
                    />
                    <span className="text-muted-foreground">{t("form.climbersOf", { people: peopleCount })}</span>
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{t("form.climbingIncluded")}</p>
            </div>
          )}

          <div className="space-y-2 rounded-lg border border-border/60 p-3">
            <p className="text-sm text-muted-foreground">
              {activity !== "camping"
                ? t("form.calcClimbing", {
                  people: peopleCount,
                  price: formatCop(unitPrice),
                  total: formatCop(expectedTotal),
                })
                : t("form.calcCamping", {
                  people: peopleCount,
                  nights: Math.max(0, nights),
                  price: formatCop(unitPrice),
                  total: formatCop(expectedTotal),
                })}
            </p>
            {entry && entry.activity === activity && unitPrice !== unitPriceFor(activity, prices) && (
              <p className="text-xs text-muted-foreground">
                {t("form.keepsTariff", { price: formatCop(unitPrice) })}
              </p>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ve-paid">{t("form.amountPaid")}</Label>
                <Input
                  id="ve-paid"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={amountTouched ? amountPaid : String(expectedTotal)}
                  onChange={(e) => {
                    setAmountTouched(true)
                    setAmountPaid(e.target.value)
                  }}
                  className="h-10 w-40"
                />
              </div>
              <p
                className={`pb-2 text-sm ${difference === 0 ? "text-forest" : "text-orange-dark"}`}
                aria-live="polite"
              >
                {difference === 0
                  ? t("form.matchesTariff")
                  : difference < 0
                    ? t("row.discount", { amount: formatCop(-difference) })
                    : t("row.surplus", { amount: formatCop(difference) })}
              </p>
              {amountTouched && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mb-1"
                  onClick={() => {
                    setAmountTouched(false)
                    setAmountPaid("")
                  }}
                >
                  {t("form.useTariff")}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{t("form.amountHint")}</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ve-notes">{t("form.notes")}</Label>
            <Textarea
              id="ve-notes"
              maxLength={VISITOR_LIMITS.maxNotes}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("form.notesPlaceholder")}
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            form="visitor-entry-form"
            disabled={isPending}
            className="bg-forest text-white hover:bg-forest/90"
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("form.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Delete (admin only) ───────────────────────────────────────────────────────

function DeleteEntryDialog({
  entry,
  open,
  onOpenChange,
  onDeleted,
}: {
  entry: VisitorEntryRow
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const t = useTranslations("Panel.visitors")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => deleteVisitorEntryAction(entry.id))
      if (!result.ok) {
        setError(t(`errors.${result.error}`))
        return
      }
      toast.success(t("deleteSuccess"))
      onDeleted()
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!isPending) onOpenChange(o) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("delete.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(entry.entryTime ? "delete.confirm" : "delete.confirmNoTime", {
              people: entry.people,
              date: formatIsoDate(entry.entryDate),
              time: entry.entryTime,
              amount: formatCop(entry.amountPaid),
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t("cancel")}</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={handleDelete}
            className="text-white"
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("delete.button")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
