"use client"

import { useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Check, ShieldCheck, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useRouter } from "@/i18n/navigation"
import { runAction } from "@/lib/client/run-action"
import type { ErrorEventRow } from "@/lib/db/schema"
import { formatDateTime } from "@/lib/format-date"
import { deleteResolvedErrorEventsAction, resolveErrorEventAction } from "@/lib/monitoring/actions"

const SOURCES = ["server", "request", "client"] as const

/** The column is free text in the database: unknown values must not break the panel. */
function sourceKey(value: string): (typeof SOURCES)[number] {
  return SOURCES.find((source) => source === value) ?? "server"
}

export function AdminErrorsPanel({ events }: { events: ErrorEventRow[] | null }) {
  const t = useTranslations("Panel.errors")
  const locale = useLocale()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function run(action: () => Promise<{ ok: boolean }>) {
    startTransition(async () => {
      const result = await runAction(action)
      if (!result.ok) {
        toast.error(t("actionFailed"))
        return
      }
      router.refresh()
    })
  }

  const hasResolved = events?.some((event) => event.resolvedAt) ?? false

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-forest">{t("title")}</h2>
          <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
        </div>
        {hasResolved ? (
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            className="shrink-0"
            onClick={() => run(deleteResolvedErrorEventsAction)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t("deleteResolved")}
          </Button>
        ) : null}
      </div>

      {events === null ? (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm">
          {t("notReady")}
        </p>
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/60 px-4 py-12 text-center">
          <ShieldCheck className="h-8 w-8 text-forest" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {events.map((event) => (
            <li
              key={event.fingerprint}
              className={`rounded-xl border p-4 ${event.resolvedAt ? "border-border/60 opacity-70" : "border-destructive/30 bg-destructive/5"}`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={event.resolvedAt ? "secondary" : "destructive"}>
                      {t(event.resolvedAt ? "resolved" : "open")}
                    </Badge>
                    <Badge variant="outline">{t(`sources.${sourceKey(event.source)}`)}</Badge>
                    <span className="break-all text-sm font-semibold text-forest">{event.scope}</span>
                  </div>
                  <p className="break-words text-sm">{event.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("seen", {
                      count: event.hits,
                      first: formatDateTime(event.firstSeenAt, locale),
                      last: formatDateTime(event.lastSeenAt, locale),
                    })}
                  </p>
                  {event.path ? (
                    <p className="break-all text-xs text-muted-foreground">{t("path", { path: event.path })}</p>
                  ) : null}
                </div>
                {event.resolvedAt ? null : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    className="shrink-0 self-start"
                    onClick={() => run(() => resolveErrorEventAction(event.fingerprint))}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {t("resolve")}
                  </Button>
                )}
              </div>
              {event.stack ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-medium text-forest">{t("details")}</summary>
                  <pre
                    tabIndex={0}
                    className="mt-2 max-h-64 overflow-auto rounded-lg bg-stone-100 p-3 text-xs text-stone-900"
                  >
                    {event.stack}
                  </pre>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
