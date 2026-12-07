"use client"

import { useId, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Copy, Loader2, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { BackupCodesList } from "@/components/auth/backup-codes-list"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { TwoFactorSetup as SetupData } from "@/lib/auth/two-factor"
import { confirmTwoFactorSetup, startTwoFactorSetup } from "@/lib/auth/two-factor-actions"
import { TOTP_CODE_LENGTH, isTotpCode } from "@/lib/auth/two-factor-policy"
import { runAction } from "@/lib/client/run-action"

type Props = {
  /** Called after the codes are saved, with the home of that role. */
  onDone: (redirectTo: string) => void
  /** In "My profile" the person can go back without turning it on. */
  onCancel?: () => void
}

/**
 * Turns on the second step: password → scan the QR and type the first code → backup codes.
 * Used by /segundo-paso (administrators, required) and by "My profile" (staff, optional).
 */
export function TwoFactorSetup({ onDone, onCancel }: Props) {
  const t = useTranslations("TwoFactor.setup")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")
  const locale = useLocale()
  const passwordId = useId()
  const codeId = useId()
  const [setup, setSetup] = useState<SetupData | null>(null)
  const [redirectTo, setRedirectTo] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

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
      const result = await runAction(() => startTwoFactorSetup({ password }))
      if (result.ok) setSetup(result.setup)
      else setError(explain(result.error))
    })
  }

  function onCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isTotpCode(code)) {
      setError(t("errors.format"))
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => confirmTwoFactorSetup({ code, locale }))
      if (result.ok) setRedirectTo(result.redirectTo)
      else setError(explain(result.error))
    })
  }

  async function copyKey() {
    if (!setup) return
    try {
      await navigator.clipboard.writeText(setup.manualKey.replace(/\s/g, ""))
      toast.success(t("keyCopied"))
    } catch {
      toast.error(t("keyCopyFailed"))
    }
  }

  const errorText = error ? (
    <p className="text-sm text-destructive" role="alert">
      {error}
    </p>
  ) : null

  // 3. On: the backup codes, once.
  if (setup && redirectTo) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="flex items-center gap-2 text-sm font-medium text-forest">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          {t("enabled")}
        </p>
        <BackupCodesList codes={setup.backupCodes} doneLabel={t("finish")} onDone={() => onDone(redirectTo)} />
      </div>
    )
  }

  // 2. Scan and type the first code.
  if (setup) {
    return (
      <form className="flex flex-col gap-5" onSubmit={onCode} noValidate>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>{t("step1")}</li>
          <li>{t("step2")}</li>
          <li>{t("step3")}</li>
        </ol>

        {/* An <img> and not inline SVG: nothing from the server is written into the page. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={setup.qrImage}
          alt={t("qrAlt")}
          width={208}
          height={208}
          className="mx-auto h-52 w-52 rounded-lg border border-border bg-white p-2"
        />

        <div className="space-y-1.5">
          <p className="text-sm text-muted-foreground">{t("manual")}</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 select-all break-all rounded-lg border border-border bg-beige/50 px-3 py-2 text-center font-mono text-sm text-forest">
              {setup.manualKey}
            </code>
            <Button type="button" variant="outline" size="icon" onClick={copyKey} aria-label={t("copyKey")}>
              <Copy className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={codeId}>{t("codeLabel")}</Label>
          <Input
            id={codeId}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={TOTP_CODE_LENGTH}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            aria-invalid={error ? true : undefined}
            className="h-12 border-border bg-beige/50 text-center text-xl tracking-[0.4em] focus-visible:ring-forest"
          />
        </div>

        {errorText}

        <Button type="submit" disabled={isPending} className="h-10 bg-forest text-white hover:bg-forest/90">
          {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {t("activate")}
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" disabled={isPending} onClick={onCancel}>
            {t("cancel")}
          </Button>
        ) : null}
      </form>
    )
  }

  // 1. The password, so a session left open on a borrowed computer cannot do it.
  return (
    <form className="flex flex-col gap-5" onSubmit={onPassword}>
      <p className="text-sm text-muted-foreground">{t("passwordIntro")}</p>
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
      {errorText}
      <Button type="submit" disabled={isPending} className="h-10 bg-forest text-white hover:bg-forest/90">
        {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {t("continue")}
      </Button>
      {onCancel ? (
        <Button type="button" variant="ghost" disabled={isPending} onClick={onCancel}>
          {t("cancel")}
        </Button>
      ) : null}
    </form>
  )
}
