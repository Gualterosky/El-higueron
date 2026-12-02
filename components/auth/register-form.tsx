"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Loader2, UserPlus } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { signIn } from "@/lib/auth-client"
import { runAction } from "@/lib/client/run-action"
import { registerWithEmailOrPhone } from "@/lib/auth/actions"
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { homePathForRole, isRole } from "@/lib/auth/roles"
import { navigateWithFullReload } from "@/lib/auth/full-reload-navigation"
import { PrivacyConsentField } from "@/components/privacy-consent-field"

export function RegisterForm() {
  const t = useTranslations("Register")
  const tConsent = useTranslations("PrivacyConsent")
  const tRateLimit = useTranslations("RateLimit")
  const tPage = useTranslations("ErrorPage")
  const locale = useLocale()
  const [error, setError] = useState<string | null>(null)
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

    startTransition(async () => {
      const registerResult = await runAction(() =>
        registerWithEmailOrPhone({ name, identifier, password, privacyConsent }),
      )

      if (!registerResult.ok) {
        if (registerResult.error === "connection") {
          setError(tPage("connection"))
          return
        }
        if (registerResult.error === "rate_limited") {
          setError(tRateLimit("form"))
          return
        }
        setError(t(registerResult.error === "taken" ? "errors.taken" : "errors.failed"))
        return
      }

      // The account already exists here: if signing in fails, go to the login page
      // instead of saying that the registration failed.
      let signInResult
      try {
        signInResult =
          registerResult.method === "email"
            ? await signIn.email({ email: registerResult.identifier, password })
            : await signIn.phoneNumber({ phoneNumber: registerResult.identifier, password })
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
    })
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

      <p className="text-center text-sm text-muted-foreground">
        {t("hasAccount")}{" "}
        <Link href="/login" className="font-medium text-forest hover:underline">
          {t("loginLink")}
        </Link>
      </p>
    </form>
  )
}
