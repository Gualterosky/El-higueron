"use client"

import { useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Check, ShieldAlert } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useRouter } from "@/i18n/navigation"
import type { SecurityAlertItem } from "@/lib/auth/security-alerts"
import { markSecurityAlertsReadAction } from "@/lib/auth/security-alert-actions"
import { runAction } from "@/lib/client/run-action"
import { formatDateTime } from "@/lib/format-date"

const ROLES = ["administrador", "staff", "visitante"] as const

/** Accounts that reached the limit of sign-in attempts (system_architecture.md 39). */
export function SecurityAlertsCard({ alerts }: { alerts: SecurityAlertItem[] | null }) {
  const t = useTranslations("Panel.securityAlerts")
  const locale = useLocale()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function markRead(id?: string) {
    startTransition(async () => {
      const result = await runAction(() => markSecurityAlertsReadAction(id))
      if (!result.ok) {
        toast.error(t("actionFailed"))
        return
      }
      router.refresh()
    })
  }

  if (alerts === null) return null
  const unread = alerts.filter((alert) => !alert.readAt).length

  return (
    <section className="mb-8 space-y-4" aria-labelledby="security-alerts-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 id="security-alerts-title" className="text-2xl font-semibold text-forest">
            {t("title")}
          </h2>
          <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
        </div>
        {unread > 0 ? (
          <Button type="button" variant="outline" disabled={isPending} className="shrink-0" onClick={() => markRead()}>
            <Check className="h-4 w-4" aria-hidden="true" />
            {t("markAll")}
          </Button>
        ) : null}
      </div>

      {alerts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="space-y-3">
          {alerts.map((alert) => {
            const role = ROLES.find((item) => item === alert.userRole) ?? "visitante"
            return (
              <li
                key={alert.id}
                className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-start sm:justify-between ${
                  alert.readAt ? "border-border/60 opacity-70" : "border-destructive/30 bg-destructive/5"
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
                    <Badge variant={alert.readAt ? "secondary" : "destructive"}>{t(alert.readAt ? "seen" : "new")}</Badge>
                    <Badge variant="outline">{t(`roles.${role}`)}</Badge>
                    <span className="break-all text-sm font-semibold text-forest">{alert.userName}</span>
                  </div>
                  <p className="break-all text-sm text-muted-foreground">
                    {alert.userPhone ? `${alert.userEmail} · ${alert.userPhone}` : alert.userEmail}
                  </p>
                  <p className="text-sm">{t("locked")}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(alert.createdAt, locale)}</p>
                </div>
                {alert.readAt ? null : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    className="shrink-0 self-start"
                    onClick={() => markRead(alert.id)}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {t("markRead")}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
