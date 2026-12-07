"use client"

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { signIn } from "@/lib/auth-client"
import { startGoogleSignUp } from "@/lib/auth/actions"
import { runAction } from "@/lib/client/run-action"

/** `?error=` codes that Better Auth adds when the sign-in with Google fails (section 34). */
type ErrorKey = "noAccount" | "notLinked" | "team" | "consent" | "emailNotVerified" | "cancelled" | "failed"

const ERROR_KEYS: Partial<Record<string, ErrorKey>> = {
  signup_disabled: "noAccount",
  account_not_linked: "notLinked",
  GOOGLE_TEAM_ACCOUNT: "team",
  GOOGLE_CONSENT_REQUIRED: "consent",
  GOOGLE_EMAIL_NOT_VERIFIED: "emailNotVerified",
  email_not_verified: "emailNotVerified",
  access_denied: "cancelled",
}

/** The text for an `?error=` of the page, or null when there is none. */
export function useGoogleError(code: string | undefined): string | null {
  const t = useTranslations("GoogleSignIn.errors")
  if (!code) return null
  // Only known keys (own properties, not "constructor"): the code comes from the
  // address and anybody can change it.
  return t((Object.hasOwn(ERROR_KEYS, code) && ERROR_KEYS[code]) || "failed")
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="mr-2 h-4 w-4" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"
      />
    </svg>
  )
}

/**
 * "Continue with Google". In the login it only opens existing accounts; in the
 * registration it first records the privacy consent (`canStart` checks the box).
 */
export function GoogleSignInButton({
  mode,
  canStart = () => true,
  onError,
}: {
  mode: "login" | "register"
  /** False stops the click: the form shows why (the consent box, for example). */
  canStart?: () => boolean
  onError: (message: string | null) => void
}) {
  const t = useTranslations("GoogleSignIn")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")
  const locale = useLocale()
  const [isPending, setPending] = useState(false)

  async function start() {
    onError(null)
    if (!canStart()) return
    setPending(true)

    if (mode === "register") {
      const prepared = await runAction(() => startGoogleSignUp({ privacyConsent: true }))
      if (!prepared.ok) {
        setPending(false)
        onError(
          prepared.error === "connection"
            ? tPage("connection")
            : prepared.error === "rate_limited"
              ? tRateLimit("form")
              : t("errors.failed"),
        )
        return
      }
    }

    const home = `/${locale}/cuenta`
    try {
      const { error } = await signIn.social({
        provider: "google",
        callbackURL: home,
        newUserCallbackURL: home,
        errorCallbackURL: `/${locale}/${mode === "register" ? "registro" : "login"}`,
        requestSignUp: mode === "register",
      })
      // Without an error the browser is already going to Google: the button stays busy.
      if (!error) return
      setPending(false)
      onError(error.status === 429 ? tRateLimit("login") : t("errors.failed"))
    } catch {
      setPending(false)
      onError(tPage("connection"))
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={isPending}
      onClick={start}
      className="h-10 w-full border-border bg-white text-foreground hover:bg-beige/60"
    >
      {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <GoogleLogo />}
      {t("button")}
    </Button>
  )
}

/** The line with "or" between the form and the Google button. */
export function SignInDivider() {
  const t = useTranslations("GoogleSignIn")
  return (
    <div className="flex items-center gap-3 text-xs uppercase text-muted-foreground">
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
      {t("or")}
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  )
}
