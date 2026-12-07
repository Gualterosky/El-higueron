"use client"

import { useId, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react"
import { BackupCodesList } from "@/components/auth/backup-codes-list"
import { TwoFactorSetup } from "@/components/auth/two-factor-setup"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useRouter } from "@/i18n/navigation"
import { disableMyTwoFactor, renewMyBackupCodes } from "@/lib/auth/two-factor-actions"
import { runAction } from "@/lib/client/run-action"

export type TwoFactorPanelState = {
  enabled: boolean
  /** Administrators: it cannot be turned off. */
  required: boolean
  backupCodesLeft: number | null
}

type Mode = "idle" | "setup" | "renew" | "disable"

/** Few codes left: time to make new ones. */
const FEW_CODES = 3

/** "Second step" in My profile, for administrators and staff (section 33). */
export function TwoFactorSection({ state }: { state: TwoFactorPanelState }) {
  const t = useTranslations("TwoFactor.profile")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")
  const locale = useLocale()
  const router = useRouter()
  const passwordId = useId()
  const [mode, setMode] = useState<Mode>("idle")
  const [newCodes, setNewCodes] = useState<string[] | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function open(next: Mode) {
    setMessage(null)
    setError(null)
    setMode(next)
  }

  function explain(problem: string): string {
    if (problem === "connection") return tPage("connection")
    if (problem === "rate_limited") return tRateLimit("form")
    return t.has(`errors.${problem}`) ? t(`errors.${problem}`) : t("errors.failed")
  }

  function onPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get("password") ?? "")
    setError(null)
    startTransition(async () => {
      if (mode === "renew") {
        const result = await runAction(() => renewMyBackupCodes({ password, locale }))
        if (!result.ok) return setError(explain(result.error))
        setNewCodes(result.backupCodes)
        return
      }
      const result = await runAction(() => disableMyTwoFactor({ password, locale }))
      if (!result.ok) return setError(explain(result.error))
      setMode("idle")
      setMessage(t("disabled"))
      router.refresh()
    })
  }

  function finish(text: string) {
    setMode("idle")
    setNewCodes(null)
    setMessage(text)
    router.refresh()
  }

  let body: React.ReactNode = null
  if (mode === "setup") {
    body = <TwoFactorSetup onDone={() => finish(t("enabledNow"))} onCancel={() => setMode("idle")} />
  } else if (mode === "renew" && newCodes) {
    body = <BackupCodesList codes={newCodes} doneLabel={t("done")} onDone={() => finish(t("renewed"))} />
  } else if (mode === "renew" || mode === "disable") {
    body = (
      <form className="flex flex-col gap-4" onSubmit={onPassword}>
        <p className="text-sm text-muted-foreground">{t(mode === "renew" ? "renewIntro" : "disableIntro")}</p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={passwordId}>{t("password")}</Label>
          <Input
            id={passwordId}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
          />
        </div>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            disabled={isPending}
            className={mode === "renew" ? "bg-forest text-white hover:bg-forest/90" : "bg-destructive text-white hover:bg-destructive/90"}
          >
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {t(mode === "renew" ? "renewConfirm" : "disableConfirm")}
          </Button>
          <Button type="button" variant="outline" disabled={isPending} onClick={() => setMode("idle")}>
            {t("cancel")}
          </Button>
        </div>
      </form>
    )
  }

  const left = state.backupCodesLeft

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h3 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-forest">
            {t("title")}
            <Badge variant={state.enabled ? "secondary" : "outline"}>{t(state.enabled ? "on" : "off")}</Badge>
          </h3>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("description")}</p>
          {state.required ? <p className="max-w-2xl text-sm text-muted-foreground">{t("required")}</p> : null}
          {state.enabled && left !== null ? (
            <p className={`text-sm ${left <= FEW_CODES ? "font-medium text-destructive" : "text-muted-foreground"}`}>
              {t("codesLeft", { count: left })}
            </p>
          ) : null}
        </div>
        {mode === "idle" ? (
          <div className="flex shrink-0 flex-wrap gap-2">
            {state.enabled ? (
              <>
                <Button type="button" variant="outline" onClick={() => open("renew")}>
                  {t("renew")}
                </Button>
                {state.required ? null : (
                  <Button type="button" variant="outline" onClick={() => open("disable")}>
                    <ShieldOff className="mr-2 h-4 w-4" aria-hidden="true" />
                    {t("disable")}
                  </Button>
                )}
              </>
            ) : (
              <Button type="button" variant="outline" onClick={() => open("setup")}>
                <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" />
                {t("enable")}
              </Button>
            )}
          </div>
        ) : null}
      </div>

      <p role="status" className="text-sm font-medium text-forest empty:hidden">
        {message}
      </p>

      {body ? <div className="max-w-md">{body}</div> : null}
    </section>
  )
}
