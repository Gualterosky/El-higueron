"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { CheckCircle2, KeyRound, Loader2, Mail } from "lucide-react"
import { EmailCodeStep } from "@/components/auth/email-code-step"
import { PasswordFields, usePasswordErrors } from "@/components/auth/password-fields"
import { PhoneCodeCard } from "@/components/auth/phone-code-card"
import { useEmailCodeErrors } from "@/components/auth/use-email-code-errors"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Link } from "@/i18n/navigation"
import { confirmPhoneRecovery, requestPhoneRecovery } from "@/lib/auth/phone-actions"
import type { PhoneCodeView } from "@/lib/auth/phone-code-view"
import { confirmPasswordRecovery, requestPasswordRecovery } from "@/lib/auth/security-actions"
import { runAction } from "@/lib/client/run-action"
import { normalizeContact } from "@/lib/contacts/normalize"

/**
 * - code: the email got a code.
 * - whatsapp: the code to send by WhatsApp; the team checks it (section 35).
 * - phonePassword: the team verified it; phone + that code + the new password.
 */
type Step = "start" | "code" | "whatsapp" | "phonePassword" | "done"

export function RecoverPasswordForm({ defaultEmail }: {
  /** An account opened with Google creating its first password (section 34). */
  defaultEmail?: string
} = {}) {
  const t = useTranslations("RecoverPassword")
  const locale = useLocale()
  const codeError = useEmailCodeErrors()
  const passwords = usePasswordErrors()
  const [identifier, setIdentifier] = useState(defaultEmail ?? "")
  /** The email or phone as it was normalized when the code was asked for. */
  const [target, setTarget] = useState("")
  const [phoneCode, setPhoneCode] = useState<PhoneCodeView | null>(null)
  const [step, setStep] = useState<Step>("start")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  async function requestEmail(email: string): Promise<string | null> {
    const result = await runAction(() => requestPasswordRecovery({ email, locale }))
    if (result.ok) return null
    return result.error === "validation" ? t("errors.email") : codeError(result.error)
  }

  function explainPhoneRequest(error: string): string {
    switch (error) {
      case "connection":
      case "rate_limited":
        return codeError(error)
      case "validation":
        return t("errors.email")
      case "pending":
        return t("errors.pending")
      default:
        return codeError("failed")
    }
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const contact = normalizeContact(identifier)
    if (!contact) {
      setError(t("errors.email"))
      return
    }
    startTransition(async () => {
      setTarget(contact.value)
      if (contact.kind === "email") {
        const problem = await requestEmail(contact.value)
        if (problem) setError(problem)
        else setStep("code")
        return
      }
      const result = await runAction(() => requestPhoneRecovery({ phone: contact.value, locale }))
      if (!result.ok) {
        setError(explainPhoneRequest(result.error))
        return
      }
      setPhoneCode(result.view)
      setStep("whatsapp")
    })
  }

  async function confirmEmail(code: string, form: FormData): Promise<string | null> {
    const problem = passwords.check(form)
    if (problem) return problem
    const newPassword = String(form.get("newPassword") ?? "")
    const result = await runAction(() =>
      confirmPasswordRecovery({ email: target, code, newPassword, locale }),
    )
    return finishOrExplain(result)
  }

  function finishOrExplain(result: { ok: true } | { ok: false; error: string }): string | null {
    if (result.ok) {
      setStep("done")
      return null
    }
    switch (result.error) {
      case "invalid_code":
        return t("errors.code")
      case "connection":
      case "rate_limited":
        return codeError(result.error)
      default:
        return passwords.explain(result.error)
    }
  }

  function onPhonePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const problem = passwords.check(form)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    const phone = String(form.get("phone") ?? "")
    const code = String(form.get("code") ?? "")
    const newPassword = String(form.get("newPassword") ?? "")
    startTransition(async () => {
      const result = await runAction(() => confirmPhoneRecovery({ phone, code, newPassword, locale }))
      setError(finishOrExplain(result))
    })
  }

  function openPhonePassword() {
    setError(null)
    setStep("phonePassword")
  }

  if (step === "done") {
    return (
      <div className="flex flex-col items-center gap-4 text-center" role="status">
        <CheckCircle2 className="h-10 w-10 text-forest" aria-hidden="true" />
        <p className="text-sm text-foreground">{t("done")}</p>
        <Button asChild className="h-10 w-full bg-forest text-white hover:bg-forest/90">
          <Link href="/login">{t("signIn")}</Link>
        </Button>
      </div>
    )
  }

  if (step === "code") {
    return (
      <EmailCodeStep
        email={target}
        intro={t("sent", { email: target })}
        onConfirm={confirmEmail}
        onResend={() => requestEmail(target)}
        onBack={() => setStep("start")}
        backLabel={t("otherEmail")}
      >
        <PasswordFields askCurrent={false} />
      </EmailCodeStep>
    )
  }

  if (step === "whatsapp" && phoneCode) {
    return (
      <div className="flex flex-col gap-5">
        <PhoneCodeCard view={phoneCode} />
        <p className="text-sm text-muted-foreground">{t("phoneNext")}</p>
        <Button type="button" className="h-10 w-full bg-forest text-white hover:bg-forest/90" onClick={openPhonePassword}>
          <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("haveCode")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setStep("start")}>
          {t("otherEmail")}
        </Button>
      </div>
    )
  }

  if (step === "phonePassword") {
    return (
      <form className="flex flex-col gap-5" onSubmit={onPhonePassword}>
        <p className="text-sm text-muted-foreground">{t("phoneProved")}</p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="recoverPhone">{t("phone")}</Label>
          <Input
            id="recoverPhone"
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={40}
            required
            defaultValue={phoneCode?.phone ?? (normalizeContact(identifier)?.kind === "phone" ? identifier : "")}
            className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="recoverCode">{t("code")}</Label>
          <Input
            id="recoverCode"
            name="code"
            type="text"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            maxLength={12}
            required
            defaultValue={phoneCode?.code ?? ""}
            className="h-10 border-border bg-beige/50 font-mono uppercase tracking-widest focus-visible:ring-forest"
          />
        </div>
        <PasswordFields askCurrent={false} />
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={isPending} className="h-10 w-full bg-forest text-white hover:bg-forest/90">
          {isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          {t("savePassword")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setStep("start")}>
          {t("otherEmail")}
        </Button>
      </form>
    )
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit}>
      <p className="text-sm text-muted-foreground">{t("description")}</p>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="recoverEmail">{t("email")}</Label>
        <Input
          id="recoverEmail"
          type="text"
          autoComplete="username"
          placeholder={t("placeholder")}
          maxLength={200}
          required
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
        />
      </div>

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        disabled={isPending}
        className="h-10 w-full bg-forest text-white hover:bg-forest/90"
      >
        {isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Mail className="mr-2 h-4 w-4" aria-hidden="true" />
        )}
        {t("submit")}
      </Button>

      <Button type="button" variant="outline" className="h-10 w-full" onClick={openPhonePassword}>
        {t("haveCode")}
      </Button>

      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-forest hover:underline">
          {t("backToLogin")}
        </Link>
      </p>
    </form>
  )
}
