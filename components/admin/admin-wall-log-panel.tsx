"use client"

import { useMemo, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { runAction } from "@/lib/client/run-action"
import { bogotaToday } from "@/lib/date"
import { useRouter } from "@/i18n/navigation"
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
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
  createWallLogEntryAction,
  deleteWallLogEntryAction,
  updateWallLogEntryAction,
  type WallLogInput,
} from "@/lib/muro/bitacora/actions"
import type { WallLogEntry } from "@/lib/muro/bitacora/queries"
import {
  ANCHOR_TYPES,
  MAX_BOLT_NUMBER,
  MAX_NOTES_LENGTH,
  WALL_INAUGURATION_DATE,
  formatBoltId,
  isAnchorType,
} from "@/lib/muro/bitacora/types"
import { cn } from "@/lib/utils"

export type WallLogRoute = {
  id: string
  level: string
  boltCount: number | null
}

type Props = {
  routes: WallLogRoute[]
  entries: WallLogEntry[]
}

const ALL = "__all__"
const NO_ANCHOR = "__none__"

function formatDate(date: string) {
  const [year, month, day] = date.split("-")
  if (!year || !month || !day) return date
  return `${day}/${month}/${year}`
}

/** "1-3, 7" → [1,2,3,7]; null if the text is not valid. */
function parseBoltInput(text: string): number[] | null {
  const result = new Set<number>()
  for (const part of text.split(",").map((p) => p.trim()).filter(Boolean)) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part)
    if (!match) return null
    const from = Number(match[1])
    const to = match[2] ? Number(match[2]) : from
    if (from < 1 || to < from || to > MAX_BOLT_NUMBER) return null
    for (let n = from; n <= to; n++) result.add(n)
  }
  return [...result].sort((a, b) => a - b)
}

function formatBoltList(routeId: string, bolts: number[]) {
  return bolts.map((n) => formatBoltId(routeId, n)).join(", ")
}

export function AdminWallLogPanel({ routes, entries }: Props) {
  const t = useTranslations("Panel.wallLog")
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [editEntry, setEditEntry] = useState<WallLogEntry | null>(null)
  const [deleteEntry, setDeleteEntry] = useState<WallLogEntry | null>(null)
  const [routeFilter, setRouteFilter] = useState<string>(ALL)

  const changesByRoute = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of entries) map.set(entry.routeId, (map.get(entry.routeId) ?? 0) + 1)
    return map
  }, [entries])

  const totalBolts = routes.reduce((sum, route) => sum + (route.boltCount ?? 0), 0)
  const visibleEntries = routeFilter === ALL ? entries : entries.filter((e) => e.routeId === routeFilter)

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-forest">{t("title")}</h2>
        <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
      </div>

      <section className="space-y-3">
        <h3 className="text-lg font-medium text-forest">{t("initial.title")}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border/60 bg-beige/20 p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {t("initial.inaugurationDate")}
            </p>
            <p className="mt-1 font-medium text-foreground">{formatDate(WALL_INAUGURATION_DATE)}</p>
          </div>
          <div className="rounded-xl border border-border/60 bg-beige/20 p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {t("initial.boltType")}
            </p>
            <p className="mt-1 font-medium text-foreground">{t("initial.boltTypeValue")}</p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-medium text-forest">{t("routes.title")}</h3>
        <div className="rounded-xl border border-border/60">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("routes.route")}</TableHead>
                <TableHead>{t("routes.grade")}</TableHead>
                <TableHead className="text-right">{t("routes.bolts")}</TableHead>
                <TableHead className="text-right">{t("routes.changes")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {routes.map((route) => (
                <TableRow
                  key={route.id}
                  className="cursor-pointer"
                  onClick={() => setRouteFilter(route.id)}
                >
                  <TableCell className="font-medium">{route.id}</TableCell>
                  <TableCell className="text-muted-foreground">{route.level}</TableCell>
                  <TableCell className="text-right">
                    {route.boltCount ?? (
                      <span className="text-muted-foreground">{t("routes.undefined")}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">{changesByRoute.get(route.id) ?? 0}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">{t("routes.totalBolts", { count: totalBolts })}</p>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-lg font-medium text-forest">{t("history.title")}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={routeFilter} onValueChange={setRouteFilter}>
              <SelectTrigger className="h-10 w-48" aria-label={t("history.filterLabel")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("history.filterAll")}</SelectItem>
                {routes.map((route) => (
                  <SelectItem key={route.id} value={route.id}>
                    {route.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="gap-2 bg-forest text-white hover:bg-forest/90"
            >
              <Plus className="h-4 w-4" />
              {t("addChange")}
            </Button>
          </div>
        </div>

        {visibleEntries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
            {entries.length === 0 ? t("history.empty") : t("history.emptyFiltered")}
          </p>
        ) : (
          <div className="space-y-3">
            {visibleEntries.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/60 p-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-forest">{formatDate(entry.changeDate)}</span>
                    <Badge variant="outline">{entry.routeId}</Badge>
                    {isAnchorType(entry.anchorType) && (
                      <Badge className="border-transparent bg-forest text-white">
                        {t(`anchorTypes.${entry.anchorType}`)}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-foreground">
                    <span className="text-muted-foreground">{t("history.boltsLabel")}: </span>
                    {formatBoltList(entry.routeId, entry.boltNumbers)}
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                    {entry.notes || t("history.noNotes")}
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditEntry(entry)}
                    aria-label={t("editChange")}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleteEntry(entry)}
                    aria-label={t("deleteChange")}
                    className="text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {createOpen && (
        <EntryFormDialog
          routes={routes}
          defaultRouteId={routeFilter === ALL ? undefined : routeFilter}
          open
          onOpenChange={setCreateOpen}
          onSaved={() => {
            setCreateOpen(false)
            router.refresh()
          }}
        />
      )}

      {editEntry && (
        <EntryFormDialog
          routes={routes}
          entry={editEntry}
          open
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
          open
          onOpenChange={(open) => {
            if (!open) setDeleteEntry(null)
          }}
          onDeleted={() => {
            setDeleteEntry(null)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function EntryFormDialog({
  routes,
  entry,
  defaultRouteId,
  open,
  onOpenChange,
  onSaved,
}: {
  routes: WallLogRoute[]
  entry?: WallLogEntry
  defaultRouteId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useTranslations("Panel.wallLog")
  const tPage = useTranslations("ErrorPage")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [routeId, setRouteId] = useState(entry?.routeId ?? defaultRouteId ?? "")
  const [selected, setSelected] = useState<number[]>(entry?.boltNumbers ?? [])
  const [boltText, setBoltText] = useState(entry?.boltNumbers.join(", ") ?? "")
  const [anchorType, setAnchorType] = useState<string>(
    isAnchorType(entry?.anchorType) ? entry.anchorType : NO_ANCHOR,
  )

  const route = routes.find((r) => r.id === routeId)
  const boltCount = route?.boltCount ?? null

  function changeRoute(value: string) {
    setRouteId(value)
    setSelected([])
    setBoltText("")
  }

  function toggleBolt(n: number) {
    setSelected((prev) =>
      prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n].sort((a, b) => a - b),
    )
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const form = new FormData(event.currentTarget)
    const changeDate = String(form.get("changeDate") ?? "")
    const notes = String(form.get("notes") ?? "")

    if (!routeId) return setError(t("errors.noRoute"))

    let boltNumbers: number[] | null
    if (boltCount !== null) boltNumbers = selected
    else boltNumbers = parseBoltInput(boltText)
    if (boltNumbers === null) return setError(t("errors.invalidBolts"))
    if (boltNumbers.length === 0) return setError(t("errors.noBolts"))

    const input: WallLogInput = {
      routeId,
      boltNumbers,
      changeDate,
      anchorType: anchorType === NO_ANCHOR ? null : (anchorType as (typeof ANCHOR_TYPES)[number]),
      notes,
    }

    startTransition(async () => {
      const result = await runAction(() =>
        entry ? updateWallLogEntryAction(entry.id, input) : createWallLogEntryAction(input),
      )
      if (!result.ok) {
        setError(result.error === "connection" ? tPage("connection") : t(`errors.${result.error}`))
        return
      }
      toast.success(entry ? t("updateSuccess") : t("createSuccess"))
      onSaved()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!isPending) onOpenChange(o) }}>
      <DialogContent className="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{entry ? t("editChange") : t("addChange")}</DialogTitle>
          <DialogDescription>{t("formDescription")}</DialogDescription>
        </DialogHeader>

        <form
          id="wall-log-form"
          onSubmit={onSubmit}
          className="-mr-2 flex flex-col gap-4 overflow-y-auto py-2 pr-2"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wl-date">{t("form.date")}</Label>
            <Input
              id="wl-date"
              name="changeDate"
              type="date"
              required
              min={WALL_INAUGURATION_DATE}
              max={bogotaToday()}
              defaultValue={entry?.changeDate ?? bogotaToday()}
              className="h-10"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wl-route">{t("form.route")}</Label>
            <Select value={routeId} onValueChange={changeRoute}>
              <SelectTrigger id="wl-route" className="h-10">
                <SelectValue placeholder={t("form.routePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {routes.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.id} · {r.level}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{t("form.bolts")}</Label>
            {!route ? (
              <p className="text-xs text-muted-foreground">{t("form.selectRouteFirst")}</p>
            ) : boltCount !== null ? (
              <>
                <p className="text-xs text-muted-foreground">
                  {t("form.boltsHintKnown", { count: boltCount })}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: boltCount }, (_, i) => i + 1).map((n) => {
                    const active = selected.includes(n)
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleBolt(n)}
                        className={cn(
                          "h-9 min-w-9 rounded-md border px-2 text-sm font-medium transition-colors",
                          active
                            ? "border-forest bg-forest text-white"
                            : "border-border/60 text-muted-foreground hover:bg-beige",
                        )}
                      >
                        {n}
                      </button>
                    )
                  })}
                </div>
              </>
            ) : (
              <>
                <Input
                  value={boltText}
                  onChange={(e) => setBoltText(e.target.value)}
                  placeholder={t("form.boltsInputPlaceholder")}
                  className="h-10"
                />
                <p className="text-xs text-muted-foreground">{t("form.boltsHintUnknown")}</p>
              </>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wl-anchor">{t("form.anchorType")}</Label>
            <Select value={anchorType} onValueChange={setAnchorType}>
              <SelectTrigger id="wl-anchor" className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_ANCHOR}>{t("form.anchorNone")}</SelectItem>
                {ANCHOR_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {t(`anchorTypes.${type}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wl-notes">{t("form.notes")}</Label>
            <Textarea
              id="wl-notes"
              name="notes"
              rows={4}
              maxLength={MAX_NOTES_LENGTH}
              defaultValue={entry?.notes ?? ""}
              placeholder={t("form.notesPlaceholder")}
            />
          </div>

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            form="wall-log-form"
            disabled={isPending}
            className="bg-forest text-white hover:bg-forest/90"
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteEntryDialog({
  entry,
  open,
  onOpenChange,
  onDeleted,
}: {
  entry: WallLogEntry
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const t = useTranslations("Panel.wallLog")
  const tPage = useTranslations("ErrorPage")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => deleteWallLogEntryAction(entry.id))
      if (!result.ok) {
        setError(result.error === "connection" ? tPage("connection") : t(`errors.${result.error}`))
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
          <AlertDialogTitle>{t("deleteChange")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("deleteConfirm", { bolts: formatBoltList(entry.routeId, entry.boltNumbers) })}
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
            {t("deleteConfirmAction")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
