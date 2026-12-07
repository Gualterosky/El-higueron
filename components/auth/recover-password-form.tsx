"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { CheckCircle2, Loader2, Mail } from "lucide-react"
import { EmailCodeStep } from "@/components/auth/email-code-step"
import { PasswordFields, usePasswordErrors } from "@/components/auth/password-fields"
import { useEmailCodeErrors } from "@/components/auth/use-email-code-errors"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Link } from "@/i18n/navigation"
import { confirmPasswordRecovery, requestPasswordRecovery } from "@/lib/auth/security-actions"
import { runAction } from "@/lib/client/run-action"
import { LEGAL_INFO } from "@/lib/legal-info"

export function RecoverPasswordForm({ defaultEmail }: {
  /** An account opened with Google creating its first password (section 34). */
  defaultEmail?: string
} = {}) {
  const t = useTranslations("RecoverPassword")
  const locale = useLocale()
  const codeError = useEmailCodeErrors()
  const passwords = usePasswordErrors()
  const [email, setEmail] = useState(defaultEmail ?? "")
  const [step, setStep] = useState<"email" | "code" | "done">("email")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  async function request(): Promise<string | null> {
    const result = await runAction(() => requestPasswordRecovery({ email, locale }))
    if (result.ok) return null
    return result.error === "validation" ? t("errors.email") : codeError(result.error)
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const problem = await request()
      if (problem) setError(problem)
      else setStep("code")
    })
  }

  async function confirm(code: string, form: FormData): Promise<string | null> {
    const problem = passwords.check(form)
    if (problem) return problem
    const newPassword = String(form.get("newPassword") ?? "")
    const result = await runAction(() =>
      confirmPasswordRecovery({ email, code, newPassword, locale }),
    )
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
        email={email}
        intro={t("sent", { email: email.trim() })}
        onConfirm={confirm}
        onResend={request}
        onBack={() => setStep("email")}
        backLabel={t("otherEmail")}
      >
        <PasswordFields askCurrent={false} />
      </EmailCodeStep>
    )
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit}>
      <p className="text-sm text-muted-foreground">{t("description")}</p>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="recoverEmail">{t("email")}</Label>
        <Input
          id="recoverEmail"
          type="email"
          autoComplete="email"
          maxLength={200}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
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

      <p className="text-sm text-muted-foreground">
        {t.rich("phoneOnly", {
          link: (chunks) => (
            <a
              href={`https://wa.me/${LEGAL_INFO.phone.replace(/\D/g, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-forest underline"
            >
              {chunks}
            </a>
          ),
        })}
      </p>

      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-forest hover:underline">
          {t("backToLogin")}
        </Link>
      </p>
    </form>
  )
}
