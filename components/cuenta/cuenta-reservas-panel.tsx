"use client"

import { useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { CalendarDays, X } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Link, useRouter } from "@/i18n/navigation"
import { runAction } from "@/lib/client/run-action"
import type { MyReservation } from "@/lib/cuenta/queries"
import { cancelMyReservationAction } from "@/lib/reservas/actions"
import { isReservationStatus } from "@/lib/reservas/types"

type Props = {
  reservations: MyReservation[]
  /** null when Reservas is switched off in the panel. */
  bookHref: "/reservas" | null
}

/** Old bookings can have types that are no longer offered. */
const TYPES = ["camping", "escalada", "muro", "boulder"] as const

function statusVariant(status: string) {
  if (status === "confirmed") return "default"
  if (status === "cancelled") return "destructive"
  return "secondary"
}

function StatusBadge({ status }: { status: string }) {
  const t = useTranslations("Cuenta")
  return (
    <Badge variant={statusVariant(status)}>
      {isReservationStatus(status) ? t(`reservas.status.${status}`) : status}
    </Badge>
  )
}

export function CuentaReservasPanel({ reservations, bookHref }: Props) {
  const t = useTranslations("Cuenta")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")
  const router = useRouter()
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null)
  const [isPending, startTransition] = useTransition()

  function cancel(id: string) {
    setMessage(null)
    startTransition(async () => {
      const result = await runAction(() => cancelMyReservationAction(id))
      if (result.ok) {
        setMessage({ text: t("reservas.cancel.done"), isError: false })
      } else {
        const text =
          result.error === "connection"
            ? tPage("connection")
            : result.error === "rate_limited"
              ? tRateLimit("form")
              : t(`reservas.cancel.errors.${result.error}`)
        setMessage({ text, isError: true })
      }
      router.refresh()
    })
  }

  function typeName(value: string): string {
    const type = TYPES.find((item) => item === value)
    return type ? t(`reservas.types.${type}`) : value
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-forest">{t("reservas.title")}</h2>
        <p className="max-w-2xl text-muted-foreground">{t("reservas.description")}</p>
      </div>

      <p
        role={message?.isError ? "alert" : "status"}
        className={`text-sm font-medium empty:hidden ${message?.isError ? "text-destructive" : "text-forest"}`}
      >
        {message?.text}
      </p>

      <div className="overflow-x-auto rounded-xl border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("reservas.columns.date")}</TableHead>
              <TableHead className="hidden sm:table-cell">{t("reservas.columns.type")}</TableHead>
              <TableHead className="hidden sm:table-cell">{t("reservas.columns.people")}</TableHead>
              <TableHead className="hidden sm:table-cell">{t("reservas.columns.status")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("reservas.columns.actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reservations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest/10 text-forest">
                      <CalendarDays className="h-6 w-6" />
                    </span>
                    <div className="space-y-1">
                      <p className="font-semibold text-foreground">{t("reservas.emptyTitle")}</p>
                      <p className="max-w-xs text-sm text-muted-foreground">
                        {t("reservas.emptyDescription")}
                      </p>
                    </div>
                    {bookHref ? (
                      <Button asChild className="mt-1 bg-orange text-white hover:bg-orange-dark">
                        <Link href={bookHref}>{t("reservas.emptyCta")}</Link>
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              reservations.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    {r.arrivalDate}
                    {/* On phones everything goes here, so the button is never off screen. */}
                    <div className="mt-1 space-y-1 text-muted-foreground sm:hidden">
                      <p>{typeName(r.type)}</p>
                      <p>
                        {t("reservas.columns.people")}: {r.numberOfPeople}
                      </p>
                      <StatusBadge status={r.status} />
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{typeName(r.type)}</TableCell>
                  <TableCell className="hidden sm:table-cell">{r.numberOfPeople}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge status={r.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    {r.canCancel ? (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            className="text-destructive"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                            {t("reservas.cancel.open")}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t("reservas.cancel.title")}</AlertDialogTitle>
                            <AlertDialogDescription>
                              {t("reservas.cancel.body", {
                                date: r.arrivalDate,
                                people: r.numberOfPeople,
                              })}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t("reservas.cancel.back")}</AlertDialogCancel>
                            <AlertDialogAction onClick={() => cancel(r.id)}>
                              {t("reservas.cancel.confirm")}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {reservations.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          {t.rich("reservas.cancel.help", {
            link: (chunks) => (
              <Link href="/contacto" className="font-medium text-forest underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      ) : null}
    </div>
  )
}
