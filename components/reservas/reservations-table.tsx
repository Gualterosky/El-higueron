"use client"

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { toBogotaDate } from "@/lib/date"
import { Check, RefreshCcw, X } from "lucide-react"
import { useRouter } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { retryReservationJobsAction, updateReservationStatusAction } from "@/lib/reservas/actions"
import { formatCop, listCampingNights } from "@/lib/reservas/pricing"
import { isReservationStatus, RESERVATION_TYPES, SYSTEM_CANCEL_REASONS } from "@/lib/reservas/types"
import type { ReservationPage } from "@/lib/reservas/queries"

type Props = {
  data: ReservationPage
  status: string
  search: string
}

function formatDate(date: string | null | undefined) {
  if (!date) return "—"
  const [year, month, day] = date.split("-")
  return year && month && day ? `${day}/${month}/${year}` : date
}

function knownSyncStatus(status: string | null): status is "pending" | "failed" | "skipped" | "ok" | "sent" | "obsolete" {
  return status != null && ["pending", "failed", "skipped", "ok", "sent", "obsolete"].includes(status)
}

const NOTICE_LABELS = {
  pre_admin: "adminEmail",
  pre_customer: "customerEmail",
  confirmed: "confirmationEmail",
  cancelled: "cancellationEmail",
  expired: "expiredEmail",
  cancelled_admin: "cancelledAdminEmail",
  expired_admin: "expiredAdminEmail",
} as const

const isNoticeKind = (kind: string): kind is keyof typeof NOTICE_LABELS => kind in NOTICE_LABELS

const isSystemReason = (reason: string): reason is (typeof SYSTEM_CANCEL_REASONS)[number] =>
  (SYSTEM_CANCEL_REASONS as readonly string[]).includes(reason)

export function ReservationsTable({ data, status, search }: Props) {
  const t = useTranslations("Panel.reservations")
  const locale = useLocale() === "en" ? "en" : "es"
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [reason, setReason] = useState("")
  const [feedback, setFeedback] = useState<string | null>(null)
  const bookedByDate = new Map(data.occupancy.map((night) => [night.date, night]))
  const nextUrl = (page: number) => `?${new URLSearchParams({ status, q: search, page: String(page) })}`

  async function change(id: string, target: "confirmed" | "cancelled") {
    setBusy(id)
    setFeedback(null)
    try {
      const result = await updateReservationStatusAction(id, target, reason)
      setFeedback(result.ok ? t("updated") : t(`errors.${result.error}`))
      if (result.ok) router.refresh()
    } catch {
      setFeedback(t("errors.failed"))
    } finally {
      setBusy(null)
      setReason("")
    }
  }

  async function retry(id: string) {
    setBusy(id)
    setFeedback(null)
    try {
      const result = await retryReservationJobsAction(id)
      setFeedback(result.ok ? t("retryRequested") : t(`errors.${result.error}`))
      router.refresh()
    } catch {
      setFeedback(t("errors.failed"))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-forest">{t("title")}</h2>
        <p className="text-muted-foreground">{t("description")}</p>
      </div>
      <section className="rounded-xl border border-forest/20 bg-forest/5 p-4">
        <h3 className="font-semibold text-forest">{t("occupancyTitle")}</h3>
        <p className="mb-3 text-sm text-muted-foreground">{data.upcoming[0]?.capacity == null ? t("unconfigured") : t("occupancyHint")}</p>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {data.upcoming.map((night) => (
            <div key={night.date} className="min-w-28 rounded-lg border border-forest/15 bg-white px-3 py-2 text-xs">
              <span className="block font-medium">{formatDate(night.date)}</span>
              <span>{night.capacity == null ? t("bookedWithoutCapacity", { booked: night.booked }) : t("nightCount", { booked: night.booked, capacity: night.capacity, remaining: night.remaining ?? 0 })}</span>
            </div>
          ))}
        </div>
      </section>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">{t("filterStatus")}
          <select name="status" defaultValue={status} className="block h-9 rounded-md border bg-white px-3">
            {(["pending", "upcoming", "confirmed", "cancelled", "all"] as const).map((value) =>
              <option key={value} value={value}>{t(`filters.${value}`)}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">{t("search")}
          <Input name="q" defaultValue={search} maxLength={100} placeholder={t("searchPlaceholder")} />
        </label>
        <Button type="submit">{t("filter")}</Button>
      </form>
      {feedback && <p role="status" className="rounded-lg border border-forest/20 p-3 text-sm">{feedback}</p>}
      {data.rows.length === 0 ? <p className="text-muted-foreground">{t("noResults")}</p> : (
        <div className="space-y-3">
          {data.rows.map((booking) => {
            const validStatus = isReservationStatus(booking.status)
            const actionable = booking.type === "camping" && validStatus
            const nights = booking.type === "camping" && booking.nights
              ? listCampingNights(booking.arrivalDate, booking.nights) : []
            const needsAttention = booking.notificationIssues > 0 ||
              booking.calendarSyncStatus === "failed" || booking.calendarSyncStatus === "pending"
            return (
              <article key={booking.id} className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold text-forest">{booking.name}</p>
                    <p className="text-xs text-muted-foreground">{booking.id}</p>
                    <p className="mt-1 text-sm">{formatDate(booking.arrivalDate)} — {formatDate(booking.departureDate)}
                      {" · "}{booking.numberOfPeople} {t("people")}
                      {booking.nights ? ` · ${booking.nights} ${t("nights")}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={booking.status === "cancelled" ? "destructive" : "secondary"}>
                      {validStatus ? t(`status.${booking.status}`) : t("unknownStatus")}
                    </Badge>
                    {booking.type !== "camping" && <Badge variant="outline">
                      {(RESERVATION_TYPES as readonly string[]).includes(booking.type)
                        ? t(`types.${booking.type}` as "types.muro") : booking.type}
                    </Badge>}
                    {needsAttention && <Badge variant="outline" className="border-orange text-orange-dark">{t("syncAttention")}</Badge>}
                  </div>
                </div>
                <details className="mt-3 border-t pt-3 text-sm">
                  <summary className="cursor-pointer font-medium">{t("details")}</summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <p>{t("contact")}: {booking.contactEmail || booking.contactPhone || booking.contactInfo}</p>
                    <p>{t("tents")}: {booking.tentCount}</p>
                    {(booking.combos ?? []).length > 0 && (
                      <p className="sm:col-span-2">
                        {t("combos")}:{" "}
                        {(booking.combos ?? [])
                          .map((combo) => t("comboLine", {
                            count: combo.quantity,
                            name: combo.name,
                            price: formatCop(combo.pricePerNight, locale),
                          }))
                          .join(" · ")}
                      </p>
                    )}
                    <p>{t("total")}: {booking.estimatedTotal == null ? t("unknown") : formatCop(booking.estimatedTotal, locale)}
                      {booking.tentCount > 0 && booking.tentPricePerNight == null ? ` + ${t("tentTbc")}` : ""}</p>
                    <p>{t("calendar")}: {knownSyncStatus(booking.calendarSyncStatus) ? t(`sync.${booking.calendarSyncStatus}`) : t("unknown")}
                      {booking.calendarSyncError && ` (${booking.calendarSyncError})`}
                    </p>
                    <p>{t("email")}: {booking.contactEmail
                      ? knownSyncStatus(booking.customerEmailStatus) ? t(`sync.${booking.customerEmailStatus}`) : t("unknown")
                      : t("phoneOnly")}</p>
                    {booking.notifications.length > 0 && <div className="sm:col-span-2">
                      <p className="font-medium">{t("notificationTitle")}</p>
                      {booking.notifications.map((notice) => <p key={notice.kind} className="text-xs text-muted-foreground">
                        {isNoticeKind(notice.kind) ? t(NOTICE_LABELS[notice.kind]) : t("unknown")}:
                        {" "}{knownSyncStatus(notice.status) ? t(`sync.${notice.status}`) : t("unknown")}
                        {notice.lastError && ` (${notice.lastError})`}
                      </p>)}
                    </div>}
                    {booking.notes && <p className="sm:col-span-2">{t("notesTitle")}: {booking.notes}</p>}
                  </div>
                  {nights.length > 0 && <div className="mt-3 flex flex-wrap gap-2">
                    {nights.map((date) => {
                      const night = bookedByDate.get(date)
                      return <span key={date} className="rounded bg-forest/5 px-2 py-1 text-xs">
                        {formatDate(date)}: {night?.capacity == null ? t("bookedWithoutCapacity", { booked: night?.booked ?? 0 }) : t("nightCount", {
                          booked: night.booked, capacity: night.capacity, remaining: night.remaining ?? 0,
                        })}
                      </span>
                    })}
                  </div>}
                  {booking.changes.length > 0 && <div className="mt-3">
                    <p className="font-medium">{t("history")}</p>
                    {booking.changes.map((change, i) => <p key={i} className="text-muted-foreground">
                      {formatDate(toBogotaDate(change.at))} · {change.reason === "expired" ? t("systemActor") : change.actorName ?? t("unknown")} · {change.previousStatus} → {change.nextStatus}
                      {change.reason ? ` · ${isSystemReason(change.reason) ? t(`systemReasons.${change.reason}`) : change.reason}` : ""}
                    </p>)}
                  </div>}
                </details>
                <div className="mt-4 flex flex-wrap gap-2">
                  {actionable && booking.status === "pending" && <AlertDialog>
                    <AlertDialogTrigger asChild><Button disabled={busy === booking.id} size="sm"><Check className="h-4 w-4" />{t("confirm")}</Button></AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader><AlertDialogTitle>{t("confirm")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("confirmPrompt", { name: booking.name })}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter><AlertDialogCancel>{t("back")}</AlertDialogCancel>
                        <AlertDialogAction onClick={() => change(booking.id, "confirmed")}>{t("confirm")}</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>}
                  {actionable && booking.status !== "cancelled" && <AlertDialog onOpenChange={() => setReason("")}>
                    <AlertDialogTrigger asChild><Button disabled={busy === booking.id} variant="outline" size="sm" className="text-destructive"><X className="h-4 w-4" />{t("cancel")}</Button></AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader><AlertDialogTitle>{t("cancel")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("cancelPrompt", { name: booking.name })}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <Textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder={t("reasonPlaceholder")} />
                      <AlertDialogFooter><AlertDialogCancel>{t("back")}</AlertDialogCancel>
                        <AlertDialogAction onClick={() => change(booking.id, "cancelled")}>{t("cancel")}</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>}
                  {needsAttention && <Button variant="ghost" size="sm" disabled={busy === booking.id} onClick={() => retry(booking.id)}>
                    <RefreshCcw className="h-4 w-4" />{t("retry")}
                  </Button>}
                  {!booking.contactEmail && booking.status !== "cancelled" && <span className="self-center text-xs text-orange-dark">{t("manualContact")}</span>}
                </div>
              </article>
            )
          })}
        </div>
      )}
      <nav className="flex items-center justify-between text-sm" aria-label={t("pagination")}>
        {data.page > 1 ? <a className="underline" href={nextUrl(data.page - 1)}>{t("previous")}</a> : <span />}
        <span>{t("pageLabel", { page: data.page, total: Math.max(1, Math.ceil(data.total / data.pageSize)) })}</span>
        {data.page * data.pageSize < data.total ? <a className="underline" href={nextUrl(data.page + 1)}>{t("next")}</a> : <span />}
      </nav>
    </div>
  )
}
