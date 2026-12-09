"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Loader2, UserPlus } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { EmailCodeStep } from "@/components/auth/email-code-step"
import { GoogleSignInButton, SignInDivider, useGoogleError } from "@/components/auth/google-sign-in-button"
import { useEmailCodeErrors } from "@/components/auth/use-email-code-errors"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { signIn } from "@/lib/auth-client"
import { runAction } from "@/lib/client/run-action"
import { confirmRegistration, registerWithEmailOrPhone, type RegisterInput } from "@/lib/auth/actions"
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { homePathForRole, isRole } from "@/lib/auth/roles"
import { navigateWithFullReload } from "@/lib/auth/full-reload-navigation"
import { PrivacyConsentField } from "@/components/privacy-consent-field"

export function RegisterForm({
  googleEnabled = false,
  googleError,
}: {
  /** Shows "Continue with Google" (section 34). */
  googleEnabled?: boolean
  /** `?error=` of the page: Google sent the person back with a problem. */
  googleError?: string
}) {
  const t = useTranslations("Register")
  const tConsent = useTranslations("PrivacyConsent")
  const codeError = useEmailCodeErrors()
  const locale = useLocale()
  const googleMessage = useGoogleError(googleError)
  const [error, setError] = useState<string | null>(googleMessage)
  /** What was typed, only in memory: it also comes back when the email must be fixed. */
  const [draft, setDraft] = useState<RegisterInput | null>(null)
  const [codeSent, setCodeSent] = useState(false)
  const [privacyConsent, setPrivacyConsent] = useState(false)
  const [consentError, setConsentError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function navigateAfterAuth(path: string) {
    navigateWithFullReload(locale, path)
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setConsentError(null)
    if (!privacyConsent) {
      setConsentError(tConsent("required"))
      return
    }

    const form = new FormData(event.currentTarget)
    const name = String(form.get("name") ?? "").trim()
    const identifier = String(form.get("identifier") ?? "").trim()
    const password = String(form.get("password") ?? "")
    const confirm = String(form.get("confirm") ?? "")

    if (password !== confirm) {
      setError(t("errors.mismatch"))
      return
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t("errors.tooShort"))
      return
    }

    const input: RegisterInput = { name, identifier, password, privacyConsent, locale }
    setDraft(input)

    startTransition(async () => {
      const result = await runAction(() => registerWithEmailOrPhone(input))
      if (result.ok && result.method === "phone") {
        // The account exists with the phone waiting for the team: /cuenta shows the code.
        await signInAndGo("phone", result.identifier, password)
        return
      }
      // "wait": the code sent a moment ago still works.
      if (result.ok || result.error === "wait") {
        setCodeSent(true)
        return
      }
      setError(explain(result.error))
    })
  }

  function explain(
    error: Parameters<typeof codeError>[0] | "taken" | "failed" | "phone_pending",
  ): string {
    if (error === "phone_pending") return t("errors.phonePending")
    return error === "taken" || error === "failed" || error === "validation"
      ? t(error === "taken" ? "errors.taken" : "errors.failed")
      : codeError(error)
  }

  async function signInAndGo(method: "email" | "phone", identifier: string, password: string) {
    // The account already exists here: if signing in fails, go to the login page
    // instead of saying that the registration failed.
    let signInResult
    try {
      signInResult =
        method === "email"
          ? await signIn.email({ email: identifier, password })
          : await signIn.phoneNumber({ phoneNumber: identifier, password })
    } catch {
      signInResult = null
    }

    if (!signInResult || signInResult.error || !signInResult.data?.user) {
      navigateAfterAuth("/login")
      return
    }

    const user = signInResult.data.user as {
      role?: string
      mustChangePassword?: boolean
    }

    if (user.mustChangePassword) {
      navigateAfterAuth("/cambiar-contrasena")
      return
    }

    const role = isRole(user.role) ? user.role : "visitante"
    navigateAfterAuth(homePathForRole(role))
  }

  if (draft && codeSent) {
    const email = draft.identifier.trim().toLowerCase()
    return (
      <EmailCodeStep
        email={email}
        onConfirm={async (code) => {
          const result = await runAction(() => confirmRegistration({ ...draft, code }))
          if (!result.ok) {
            return explain(result.error === "invalid_login" ? "failed" : result.error)
          }
          await signInAndGo("email", email, draft.password)
          return null
        }}
        onResend={async () => {
          const result = await runAction(() => registerWithEmailOrPhone(draft))
          return result.ok ? null : explain(result.error)
        }}
        onBack={() => setCodeSent(false)}
        backLabel={t("fixEmail")}
      />
    )
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">{t("name")}</Label>
        <Input
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          defaultValue={draft?.name}
          required
          className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="identifier">{t("identifier")}</Label>
        <Input
          id="identifier"
          name="identifier"
          type="text"
          placeholder={t("identifierPlaceholder")}
          autoComplete="username"
          defaultValue={draft?.identifier}
          required
          className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">{t("password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirm">{t("confirm")}</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
        />
      </div>

      <PrivacyConsentField
        id="registerPrivacyConsent"
        purpose="registro"
        checked={privacyConsent}
        onChange={(checked) => {
          setPrivacyConsent(checked)
          if (checked) setConsentError(null)
        }}
        error={consentError ?? undefined}
      />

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
          <UserPlus className="mr-2 h-4 w-4" />
        )}
        {t("submit")}
      </Button>

      {googleEnabled ? (
        <>
          <SignInDivider />
          <GoogleSignInButton
            mode="register"
            canStart={() => {
              // The same box as the form: without it nobody goes to Google.
              setConsentError(privacyConsent ? null : tConsent("required"))
              return privacyConsent
            }}
            onError={setError}
          />
        </>
      ) : null}

      <p className="text-center text-sm text-muted-foreground">
        {t("hasAccount")}{" "}
        <Link href="/login" className="font-medium text-forest hover:underline">
          {t("loginLink")}
        </Link>
      </p>
    </form>
  )
}
