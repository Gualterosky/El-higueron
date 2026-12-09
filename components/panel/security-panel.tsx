"use client"

import { useId, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { KeyRound, Laptop, Loader2, LogOut, Pencil, Smartphone } from "lucide-react"
import { PasswordFields, usePasswordErrors } from "@/components/auth/password-fields"
import { TwoFactorSection, type TwoFactorPanelState } from "@/components/panel/two-factor-section"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Link, useRouter } from "@/i18n/navigation"
import { changeMyPassword, closeMySessions, renameMySession } from "@/lib/auth/security-actions"
import { MAX_SESSION_LABEL_LENGTH, type OpenSession } from "@/lib/auth/sessions"
import { runAction } from "@/lib/client/run-action"
import { formatDateTime } from "@/lib/format-date"

const MOBILE = ["iPhone", "iPad", "Android"]

/** Accounts opened with Google: the password is created with the code by email. */
function NoPasswordSection() {
  const t = useTranslations("Cuenta.seguridad.password")
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-forest">{t("title")}</h3>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("noPassword")}</p>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <Link href="/recuperar-contrasena">
            <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
            {t("create")}
          </Link>
        </Button>
      </div>
    </section>
  )
}

function PasswordSection() {
  const t = useTranslations("Cuenta.seguridad.password")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")
  const locale = useLocale()
  const router = useRouter()
  const passwords = usePasswordErrors()
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const problem = passwords.check(form)
    setError(problem)
    if (problem) return

    startTransition(async () => {
      const result = await runAction(() =>
        changeMyPassword({
          currentPassword: String(form.get("currentPassword") ?? ""),
          newPassword: String(form.get("newPassword") ?? ""),
          locale,
        }),
      )
      if (result.ok) {
        setOpen(false)
        setSaved(true)
        // The other sessions were closed.
        router.refresh()
        return
      }
      switch (result.error) {
        case "connection":
          return setError(tPage("connection"))
        case "rate_limited":
          return setError(tRateLimit("form"))
        case "unauthorized":
          return setError(t("unauthorized"))
        default:
          return setError(passwords.explain(result.error))
      }
    })
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-forest">{t("title")}</h3>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("description")}</p>
        </div>
        {open ? null : (
          <Button
            type="button"
            variant="outline"
            className="shrink-0"
            onClick={() => {
              setSaved(false)
              setError(null)
              setOpen(true)
            }}
          >
            <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
            {t("open")}
          </Button>
        )}
      </div>

      <p role="status" className="text-sm font-medium text-forest empty:hidden">
        {saved ? t("saved") : null}
      </p>

      {open ? (
        <form className="max-w-xl space-y-5" onSubmit={onSubmit}>
          <PasswordFields askCurrent />
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={isPending} className="bg-forest text-white hover:bg-forest/90">
              {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {t("save")}
            </Button>
            <Button type="button" variant="outline" disabled={isPending} onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  )
}

/** Form to give a session a name that is easy to remember. The browser and system stay. */
function RenameSessionForm({
  item,
  device,
  onDone,
}: {
  item: OpenSession
  device: string
  onDone: (saved: boolean) => void
}) {
  const t = useTranslations("Cuenta.seguridad.sessions")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")
  const router = useRouter()
  const fieldId = useId()
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const label = String(new FormData(event.currentTarget).get("label") ?? "")
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => renameMySession({ id: item.id, label }))
      if (result.ok) {
        onDone(true)
        router.refresh()
        return
      }
      switch (result.error) {
        case "connection":
          return setError(tPage("connection"))
        case "rate_limited":
          return setError(tRateLimit("form"))
        case "too_long":
          return setError(t("errors.tooLong", { max: MAX_SESSION_LABEL_LENGTH }))
        case "not_found":
          return setError(t("errors.notFound"))
        case "unauthorized":
          return setError(t("errors.unauthorized"))
        default:
          return setError(t("errors.renameFailed"))
      }
    })
  }

  return (
    <form className="w-full space-y-3 pt-1" onSubmit={onSubmit}>
      <div className="max-w-md space-y-1.5">
        <Label htmlFor={fieldId}>{t("nameField")}</Label>
        <Input
          id={fieldId}
          name="label"
          defaultValue={item.label ?? ""}
          maxLength={MAX_SESSION_LABEL_LENGTH}
          placeholder={t("namePlaceholder")}
          autoComplete="off"
          autoFocus
          aria-describedby={`${fieldId}-hint`}
          aria-invalid={error ? true : undefined}
        />
        <p id={`${fieldId}-hint`} className="text-xs text-muted-foreground">
          {t("nameHint", { device })}
        </p>
      </div>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={isPending} className="bg-forest text-white hover:bg-forest/90">
          {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {t("save")}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={() => onDone(false)}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  )
}

function SessionsSection({ sessions }: { sessions: OpenSession[] }) {
  const t = useTranslations("Cuenta.seguridad.sessions")
  const tPage = useTranslations("ErrorPage")
  const locale = useLocale()
  const router = useRouter()
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function close(id?: string) {
    setMessage(null)
    startTransition(async () => {
      const result = await runAction(() => closeMySessions(id))
      if (!result.ok) {
        const text = result.error === "connection" ? tPage("connection") : t(`errors.${result.error}`)
        setMessage({ text, isError: true })
        return
      }
      setMessage({ text: t(id ? "closedOne" : "closedAll"), isError: false })
      router.refresh()
    })
  }

  /** Browser and system: always shown, the person cannot change them. */
  function deviceName({ browser, system }: OpenSession): string {
    if (browser && system) return t("device", { browser, system })
    return browser ?? system ?? t("unknownDevice")
  }

  /** What screen readers hear: the name first, if it has one. */
  function fullName(item: OpenSession): string {
    return item.label ? t("named", { label: item.label, device: deviceName(item) }) : deviceName(item)
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-forest">{t("title")}</h3>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("description")}</p>
        </div>
        {sessions.length > 1 ? (
          <Button
            type="button"
            variant="outline"
            className="shrink-0"
            disabled={isPending}
            onClick={() => close()}
          >
            <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
            {t("closeAll")}
          </Button>
        ) : null}
      </div>

      <p
        role={message?.isError ? "alert" : "status"}
        className={`text-sm font-medium empty:hidden ${message?.isError ? "text-destructive" : "text-forest"}`}
      >
        {message?.text}
      </p>

      <ul className="divide-y divide-border/60 rounded-xl border border-border/60 bg-beige/20">
        {sessions.map((item) => {
          const Icon = item.system && MOBILE.includes(item.system) ? Smartphone : Laptop
          const device = deviceName(item)
          const editing = editingId === item.id
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-forest/10 text-forest">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-foreground">
                  {item.label ? (
                    <>
                      <span className="break-words font-semibold text-forest">{item.label}</span>
                      <span aria-hidden="true" className="text-muted-foreground">
                        ·
                      </span>
                    </>
                  ) : null}
                  <span>{device}</span>
                  {item.isCurrent ? <Badge variant="secondary">{t("current")}</Badge> : null}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("startedAt", { date: formatDateTime(item.startedAt, locale) })}
                </p>
              </div>
              {editing ? null : (
                <div className="flex flex-wrap gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    aria-label={t("renameLabel", { device: fullName(item) })}
                    onClick={() => {
                      setMessage(null)
                      setEditingId(item.id)
                    }}
                  >
                    <Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {t("rename")}
                  </Button>
                  {item.isCurrent ? null : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      aria-label={t("closeLabel", { device: fullName(item) })}
                      onClick={() => close(item.id)}
                    >
                      {t("close")}
                    </Button>
                  )}
                </div>
              )}
              {editing ? (
                <RenameSessionForm
                  item={item}
                  device={device}
                  onDone={(saved) => {
                    setEditingId(null)
                    if (saved) setMessage({ text: t("renamed"), isError: false })
                  }}
                />
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Password, second step (team only) and open sessions, below the data of "My profile". */
export function SecurityPanel({
  sessions,
  twoFactor,
  hasPassword = true,
}: {
  sessions: OpenSession[]
  /** null for visitors: they do not have a second step. */
  twoFactor?: TwoFactorPanelState | null
  /** False for an account opened with Google that never created a password. */
  hasPassword?: boolean
}) {
  return (
    <div className="mt-10 space-y-10 border-t border-border/60 pt-8">
      {hasPassword ? <PasswordSection /> : <NoPasswordSection />}
      {twoFactor ? <TwoFactorSection state={twoFactor} /> : null}
      <SessionsSection sessions={sessions} />
    </div>
  )
}
