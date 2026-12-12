"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Loader2, Mail, Pencil, Phone, Save, UserRound } from "lucide-react"
import { EmailCodeStep } from "@/components/auth/email-code-step"
import { PhoneVerificationNotice } from "@/components/cuenta/phone-verification-notice"
import type { PhoneNotice } from "@/lib/auth/phone-notice"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useRouter } from "@/i18n/navigation"
import { updateMyProfileAction } from "@/lib/auth/profile-actions"
import { runAction } from "@/lib/client/run-action"
import { useEmailCodeErrors } from "@/components/auth/use-email-code-errors"
import type { MyProfile } from "@/lib/cuenta/queries"

/** "My profile" page shared by /admin, /staff and /cuenta. */
export function ProfilePanel({
  profile,
  phoneNotice = null,
}: {
  profile: MyProfile
  /** The phone waiting for the team, rejected or never verified (section 35). */
  phoneNotice?: PhoneNotice | null
}) {
  const t = useTranslations("Cuenta.perfil")
  const codeError = useEmailCodeErrors()
  const locale = useLocale()
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** What is waiting for the code sent to the new email. */
  const [pendingChange, setPendingChange] = useState<{
    input: { name: string; email: string; phone: string; password: string }
    email: string
  } | null>(null)
  const [isPending, startTransition] = useTransition()

  const fields = [
    { key: "name", type: "text", autoComplete: "name", maxLength: 100, icon: UserRound },
    { key: "email", type: "email", autoComplete: "email", maxLength: 200, icon: Mail },
    { key: "phone", type: "tel", autoComplete: "tel", maxLength: 40, icon: Phone },
  ] as const

  function startEditing() {
    setError(null)
    setSaved(false)
    setEditing(true)
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const form = new FormData(event.currentTarget)
    const input = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      password: String(form.get("password") ?? ""),
    }

    startTransition(async () => {
      const result = await save(input)
      if (!result.ok && result.error === "code_required") {
        setPendingChange({ input, email: result.email })
        return
      }
      const problem = explain(result)
      if (problem) setError(problem)
      else finish()
    })
  }

  type ProfileFields = { name: string; email: string; phone: string; password: string }

  const save = (input: ProfileFields, code?: string) =>
    runAction(() => updateMyProfileAction({ ...input, code, locale }))

  function explain(result: Awaited<ReturnType<typeof save>>): string | null {
    if (result.ok) return null
    switch (result.error) {
      case "connection":
      case "rate_limited":
      case "invalid_code":
      case "expired_code":
      case "email_failed":
      case "wait":
        return codeError(result.error)
      case "code_required":
        return codeError("expired_code")
      case "phone_review_required":
        // The rest is saved; the notice above the list shows the code to send.
        return null
      default:
        return t(`errors.${result.error}`)
    }
  }

  function finish() {
    setPendingChange(null)
    setEditing(false)
    setSaved(true)
    // The menu shows the name too, and it comes from the server.
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-forest">{t("title")}</h2>
          <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
        </div>
        {editing ? null : (
          <Button
            type="button"
            className="shrink-0 bg-forest text-white hover:bg-forest/90"
            onClick={startEditing}
          >
            <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
            {t("edit")}
          </Button>
        )}
      </div>

      <p role="status" className="text-sm font-medium text-forest empty:hidden">
        {saved ? t("saved") : null}
      </p>
      {pendingChange ? (
        <div className="max-w-sm">
          <EmailCodeStep
            email={pendingChange.email}
            onConfirm={async (code) => {
              const result = await save(pendingChange.input, code)
              const problem = explain(result)
              if (!problem) finish()
              return problem
            }}
            onResend={async () => {
              const result = await save(pendingChange.input)
              return !result.ok && result.error === "code_required" ? null : explain(result)
            }}
            onBack={() => setPendingChange(null)}
            backLabel={t("cancel")}
          />
        </div>
      ) : null}

      {phoneNotice && !editing && !pendingChange ? (
        <PhoneVerificationNotice notice={phoneNotice} onChangePhone={startEditing} />
      ) : null}

      {pendingChange ? null : editing ? (
        <form className="max-w-xl space-y-5" onSubmit={onSubmit}>
          {fields.map(({ key, type, autoComplete, maxLength }) => (
            <div key={key} className="flex flex-col gap-1.5">
              <Label htmlFor={`profile-${key}`}>{t(key)}</Label>
              <Input
                id={`profile-${key}`}
                name={key}
                type={type}
                autoComplete={autoComplete}
                maxLength={maxLength}
                required={key === "name"}
                defaultValue={profile[key] ?? ""}
                className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
              />
            </div>
          ))}
          <p className="text-sm text-muted-foreground">{t("loginNote")}</p>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-password">{t("currentPassword")}</Label>
            <Input
              id="profile-password"
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={128}
              className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
            />
            <p className="text-xs text-muted-foreground">{t("passwordNote")}</p>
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
              className="bg-forest text-white hover:bg-forest/90"
            >
              {isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              {t("save")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setEditing(false)}
            >
              {t("cancel")}
            </Button>
          </div>
        </form>
      ) : (
        <dl className="divide-y divide-border/60 rounded-xl border border-border/60 bg-beige/20">
          {fields.map(({ key, icon: Icon }) => (
            <div key={key} className="flex items-center gap-4 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-forest/10 text-forest">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">{t(key)}</dt>
                <dd
                  className={
                    profile[key]
                      ? "break-words font-medium text-foreground"
                      : "text-muted-foreground"
                  }
                >
                  {profile[key] ?? t("empty")}
                </dd>
                {key === "phone" && profile.phone && !profile.phoneVerified ? (
                  <dd className="mt-1 text-sm text-amber-700">{t("phoneUnverified")}</dd>
                ) : null}
              </div>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
