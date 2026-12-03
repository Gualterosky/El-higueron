"use client"

import { useEffect, useId, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Loader2, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { EMAIL_CODE_LENGTH, isEmailCode } from "@/lib/auth/email-code-format"

const WAIT_SECONDS = 60

type Props = {
  email: string
  /** Replaces "we sent a code to…" where the page cannot say that the account exists. */
  intro?: string
  /** More fields of the same form. */
  children?: React.ReactNode
  /** Both answer null when all went well, or the text of the problem. */
  onConfirm: (code: string, form: FormData) => Promise<string | null>
  onResend: () => Promise<string | null>
  onBack: () => void
  backLabel: string
}

/** Asks for the code sent by email. Used by every form that sends one. */
export function EmailCodeStep({
  email,
  intro,
  children,
  onConfirm,
  onResend,
  onBack,
  backLabel,
}: Props) {
  const t = useTranslations("EmailCode")
  const inputId = useId()
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [resent, setResent] = useState(false)
  const [wait, setWait] = useState(WAIT_SECONDS)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResent(false)
    const form = new FormData(event.currentTarget)
    if (!isEmailCode(code)) {
      setError(t("errors.format"))
      return
    }
    setError(null)
    startTransition(async () => {
      const problem = await onConfirm(code, form)
      if (problem) setError(problem)
    })
  }

  function resend() {
    setError(null)
    setResent(false)
    startTransition(async () => {
      const problem = await onResend()
      if (problem) {
        setError(problem)
        return
      }
      setCode("")
      setResent(true)
      setWait(WAIT_SECONDS)
    })
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
      <div className="space-y-1 text-center">
        <MailCheck className="mx-auto h-8 w-8 text-forest" aria-hidden="true" />
        <p className="font-medium text-foreground">{t("title")}</p>
        <p className="break-words text-sm text-muted-foreground">{intro ?? t("sent", { email })}</p>
        <p className="text-sm text-muted-foreground">{t("spam")}</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={inputId}>{t("label")}</Label>
        <Input
          id={inputId}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={EMAIL_CODE_LENGTH}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className="h-12 border-border bg-beige/50 text-center text-xl tracking-[0.4em] focus-visible:ring-forest"
        />
      </div>

      {children}

      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <p role="status" className="text-sm font-medium text-forest empty:hidden">
        {resent ? t("resent") : null}
      </p>

      <Button
        type="submit"
        disabled={isPending}
        className="h-10 w-full bg-forest text-white hover:bg-forest/90"
      >
        {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {t("submit")}
      </Button>

      <div className="flex flex-col gap-2">
        <Button type="button" variant="outline" disabled={isPending || wait > 0} onClick={resend}>
          {wait > 0 ? t("resendIn", { seconds: wait }) : t("resend")}
        </Button>
        <Button type="button" variant="ghost" disabled={isPending} onClick={onBack}>
          {backLabel}
        </Button>
      </div>
    </form>
  )
}
