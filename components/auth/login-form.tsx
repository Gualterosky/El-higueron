"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Lock, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { EmailCodeStep } from "@/components/auth/email-code-step"
import { GoogleSignInButton, SignInDivider, useGoogleError } from "@/components/auth/google-sign-in-button"
import { TwoFactorStep } from "@/components/auth/two-factor-step"
import { useEmailCodeErrors } from "@/components/auth/use-email-code-errors"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { signIn } from "@/lib/auth-client"
import { confirmSignInCode, sendSignInCode } from "@/lib/auth/actions"
import { homePathForRole, isRole } from "@/lib/auth/roles"
import { normalizeContact } from "@/lib/contacts/normalize"
import { runAction } from "@/lib/client/run-action"
import { navigateWithFullReload } from "@/lib/auth/full-reload-navigation"

export function LoginForm({
  googleEnabled = false,
  googleError,
}: {
  /** Shows "Continue with Google" (section 34). */
  googleEnabled?: boolean
  /** `?error=` of the page: Google sent the person back with a problem. */
  googleError?: string
}) {
  const t = useTranslations("Login")
  const locale = useLocale()
  const tRateLimit = useTranslations("RateLimit")
  const tPage = useTranslations("ErrorPage")
  const codeError = useEmailCodeErrors()
  const googleMessage = useGoogleError(googleError)
  const [error, setError] = useState<string | null>(googleMessage)
  /** Accounts that never proved their email. Only in memory, until the code is right. */
  const [pendingLogin, setPendingLogin] = useState<{ email: string; password: string } | null>(null)
  /** Right password, second step on: the authenticator app code comes next (section 33). */
  const [needsSecondStep, setNeedsSecondStep] = useState(false)
  const [isPending, startTransition] = useTransition()

  function navigateAfterAuth(path: string) {
    navigateWithFullReload(locale, path)
  }

  /** The session is open: where this account goes. */
  function goHome(user: { role?: unknown; mustChangePassword?: unknown }) {
    if (user.mustChangePassword) {
      navigateAfterAuth("/cambiar-contrasena")
      return
    }
    navigateAfterAuth(homePathForRole(isRole(user.role) ? user.role : "visitante"))
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const form = new FormData(event.currentTarget)
    const identifier = String(form.get("identifier") ?? "").trim()
    const password = String(form.get("password") ?? "")

    const contact = normalizeContact(identifier)

    startTransition(async () => {
      if (!contact) {
        setError(t("errors.invalid"))
        return
      }
      const problem = await signInWith(contact, password)
      if (problem) setError(problem)
    })
  }

  /** Null when the page is about to change, or the text of the problem. */
  async function signInWith(
    contact: { kind: "email" | "phone"; value: string },
    password: string,
  ): Promise<string | null> {
    let result
    try {
      result =
        contact.kind === "email"
          ? await signIn.email({ email: contact.value, password })
          : await signIn.phoneNumber({ phoneNumber: contact.value, password })
    } catch {
      return tPage("connection")
    }

    const { data, error: signInError } = result

    // No session yet: Better Auth waits for the code of the app.
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      setNeedsSecondStep(true)
      return null
    }

    if (signInError?.code === "EMAIL_NOT_VERIFIED") {
      const login = { email: contact.value, password }
      const sent = await runAction(() => sendSignInCode({ ...login, locale }))
      // "wait": the code sent a moment ago still works.
      if (sent.ok || sent.error === "wait") {
        setPendingLogin(login)
        return null
      }
      return sent.error === "invalid_login" ? t("errors.invalid") : codeError(sent.error)
    }

    if (signInError || !data?.user) {
      // Only 4xx means that the data was wrong; with a server failure it may be right.
      const status = signInError?.status ?? 0
      return status === 429
        ? tRateLimit("login")
        : status >= 400 && status < 500
          ? t("errors.invalid")
          : tPage("connection")
    }

    goHome(data.user as { role?: unknown; mustChangePassword?: unknown })
    return null
  }

  if (needsSecondStep) {
    return (
      <TwoFactorStep
        onVerified={goHome}
        onRestart={(message) => {
          setNeedsSecondStep(false)
          setError(message)
        }}
        onBack={() => setNeedsSecondStep(false)}
      />
    )
  }

  if (pendingLogin) {
    return (
      <EmailCodeStep
        email={pendingLogin.email}
        onConfirm={async (code) => {
          const result = await runAction(() => confirmSignInCode({ ...pendingLogin, code }))
          if (!result.ok) {
            return result.error === "invalid_login" ? t("errors.invalid") : codeError(result.error)
          }
          return signInWith({ kind: "email", value: pendingLogin.email }, pendingLogin.password)
        }}
        onResend={async () => {
          const sent = await runAction(() => sendSignInCode({ ...pendingLogin, locale }))
          if (sent.ok) return null
          return sent.error === "invalid_login" ? t("errors.invalid") : codeError(sent.error)
        }}
        onBack={() => setPendingLogin(null)}
        backLabel={t("backToLogin")}
      />
    )
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="identifier" className="text-sm font-medium text-foreground">
          {t("identifier")}
        </Label>
        <Input
          id="identifier"
          name="identifier"
          type="text"
          placeholder={t("identifierPlaceholder")}
          autoComplete="username"
          required
          className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password" className="text-sm font-medium text-foreground">
          {t("password")}
        </Label>
        <Input
          id="password"
          name="password"
          type="password"
          placeholder="••••••••"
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

      <Button
        type="submit"
        disabled={isPending}
        className="mt-1 h-10 w-full bg-forest text-white hover:bg-forest/90"
      >
        {isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Lock className="mr-2 h-4 w-4" />
        )}
        {t("submit")}
      </Button>

      {googleEnabled ? (
        <>
          <SignInDivider />
          <GoogleSignInButton mode="login" onError={setError} />
        </>
      ) : null}

      <p className="text-center text-sm">
        <Link href="/recuperar-contrasena" className="font-medium text-forest hover:underline">
          {t("forgot")}
        </Link>
      </p>

      <p className="text-center text-sm text-muted-foreground">
        {t("noAccount")}{" "}
        <Link href="/registro" className="font-medium text-forest hover:underline">
          {t("registerLink")}
        </Link>
      </p>
    </form>
  )
}
