"use client"

import { useId, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Loader2, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"
import { TOTP_CODE_LENGTH, isTotpCode, normalizeBackupCode } from "@/lib/auth/two-factor-policy"

export type VerifiedUser = { role?: unknown; mustChangePassword?: unknown }

type Props = {
  /** The session is open: the form decides where to go. */
  onVerified: (user: VerifiedUser) => void
  /** The 10 minutes passed or there were too many tries: back to the password. */
  onRestart: (message: string) => void
  onBack: () => void
}

/**
 * After a right password, for accounts with the second step on: the code of the
 * authenticator app, or one of the backup codes. Without it no session is opened.
 */
export function TwoFactorStep({ onVerified, onRestart, onBack }: Props) {
  const t = useTranslations("TwoFactor.login")
  const tPage = useTranslations("ErrorPage")
  const inputId = useId()
  const [useBackup, setUseBackup] = useState(false)
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = useBackup ? normalizeBackupCode(code) : isTotpCode(code) ? code : null
    if (!value) {
      setError(t(useBackup ? "errors.backupFormat" : "errors.format"))
      return
    }
    setError(null)

    startTransition(async () => {
      let result
      try {
        result = useBackup
          ? await authClient.twoFactor.verifyBackupCode({ code: value })
          : await authClient.twoFactor.verifyTotp({ code: value })
      } catch {
        setError(tPage("connection"))
        return
      }
      const { data, error: verifyError } = result
      if (data?.user) {
        onVerified(data.user as VerifiedUser)
        return
      }

      switch (verifyError?.code) {
        case "INVALID_CODE":
        case "INVALID_BACKUP_CODE":
          setCode("")
          return setError(t(useBackup ? "errors.wrongBackup" : "errors.wrong"))
        case "ACCOUNT_TEMPORARILY_LOCKED":
          return setError(t("errors.locked"))
        // The sign-in expired (10 minutes) or used its 5 tries.
        case "INVALID_TWO_FACTOR_COOKIE":
        case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
          return onRestart(t("errors.restart"))
        default:
          return setError(verifyError?.status === 429 ? t("errors.locked") : tPage("connection"))
      }
    })
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
      <div className="space-y-1 text-center">
        <ShieldCheck className="mx-auto h-8 w-8 text-forest" aria-hidden="true" />
        <p className="font-medium text-foreground">{t("title")}</p>
        <p className="text-sm text-muted-foreground">{t(useBackup ? "backupIntro" : "intro")}</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={inputId}>{t(useBackup ? "backupLabel" : "label")}</Label>
        <Input
          key={useBackup ? "backup" : "app"}
          id={inputId}
          name="code"
          inputMode={useBackup ? "text" : "numeric"}
          autoComplete="one-time-code"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          maxLength={useBackup ? 11 : TOTP_CODE_LENGTH}
          value={code}
          onChange={(event) =>
            setCode(useBackup ? event.target.value.trim() : event.target.value.replace(/\D/g, ""))
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className="h-12 border-border bg-beige/50 text-center text-xl tracking-[0.3em] focus-visible:ring-forest"
        />
      </div>

      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={isPending} className="h-10 w-full bg-forest text-white hover:bg-forest/90">
        {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {t("submit")}
      </Button>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={() => {
            setUseBackup(!useBackup)
            setCode("")
            setError(null)
          }}
        >
          {t(useBackup ? "useApp" : "useBackup")}
        </Button>
        <Button type="button" variant="ghost" disabled={isPending} onClick={onBack}>
          {t("back")}
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">{t("lost")}</p>
    </form>
  )
}
