"use client"

import { useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Loader2, Mail, Pencil, Phone, Save, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useRouter } from "@/i18n/navigation"
import { updateMyProfileAction } from "@/lib/auth/profile-actions"
import { runAction } from "@/lib/client/run-action"
import type { MyProfile } from "@/lib/cuenta/queries"

/** "My profile" page shared by /admin, /staff and /cuenta. */
export function ProfilePanel({ profile }: { profile: MyProfile }) {
  const t = useTranslations("Cuenta.perfil")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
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
    }

    startTransition(async () => {
      const result = await runAction(() => updateMyProfileAction(input))
      if (!result.ok) {
        if (result.error === "connection") setError(tPage("connection"))
        else if (result.error === "rate_limited") setError(tRateLimit("form"))
        else setError(t(`errors.${result.error}`))
        return
      }
      setEditing(false)
      setSaved(true)
      // The menu shows the name too, and it comes from the server.
      router.refresh()
    })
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

      {editing ? (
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
              </div>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
