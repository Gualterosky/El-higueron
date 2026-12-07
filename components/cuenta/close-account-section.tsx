"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Link } from "@/i18n/navigation"
import { signOut } from "@/lib/auth-client"
import { navigateWithFullReload } from "@/lib/auth/full-reload-navigation"
import { closeMyAccount } from "@/lib/auth/security-actions"
import { formatDateTime } from "@/lib/format-date"
import { runAction } from "@/lib/client/run-action"

/** Only for visitors: the team accounts are closed by an administrator. */
export function CloseAccountSection({
  activeBooking,
  hasPassword = true,
}: {
  activeBooking: boolean
  /** False for an account opened with Google: closing it asks for the password. */
  hasPassword?: boolean
}) {
  const t = useTranslations("Cuenta.seguridad.closeAccount")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")
  const locale = useLocale()
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  /** Set when the account is already blocked: the day it will be deleted. */
  const [deleteAt, setDeleteAt] = useState<Date | null>(null)
  const closed = deleteAt !== null
  const [isPending, startTransition] = useTransition()

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => closeMyAccount({ password, locale }))
      if (!result.ok) {
        setError(
          result.error === "connection"
            ? tPage("connection")
            : result.error === "rate_limited"
              ? tRateLimit("form")
              : t(`errors.${result.error}`),
        )
        return
      }
      setDeleteAt(result.deleteAt)
      try {
        // The session is already gone: this only deletes its cookies.
        await signOut()
      } catch {
        // Those cookies open nothing.
      }
    })
  }

  return (
    <section className="mt-10 space-y-4 rounded-xl border border-destructive/30 bg-destructive/5 p-5">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-destructive">{t("title")}</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
          <li>{t("blocked")}</li>
          <li>{t("recover")}</li>
          <li>{t("deleted")}</li>
          <li>{t("posts")}</li>
          <li>{t("kept")}</li>
          <li>
            {t.rich("privacy", {
              link: (chunks) => (
                <Link href="/politica-de-privacidad" className="font-medium text-forest underline">
                  {chunks}
                </Link>
              ),
            })}
          </li>
        </ul>
      </div>

      {activeBooking ? (
        <p className="rounded-lg border border-destructive/30 bg-white px-4 py-3 text-sm font-medium text-foreground">
          {t.rich("activeBooking", {
            link: (chunks) => (
              <Link href="/cuenta/reservas" className="text-forest underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      ) : null}

      {hasPassword ? null : (
        <p className="rounded-lg border border-destructive/30 bg-white px-4 py-3 text-sm font-medium text-foreground">
          {t.rich("noPassword", {
            link: (chunks) => (
              <Link href="/recuperar-contrasena" className="text-forest underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}

      <AlertDialog
        onOpenChange={(open) => {
          if (closed) navigateWithFullReload(locale, "/")
          if (open) {
            setPassword("")
            setError(null)
          }
        }}
      >
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={activeBooking || !hasPassword}
            className="border-destructive/40 text-destructive"
          >
            {t("open")}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{closed ? t("closedTitle") : t("confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteAt ? t("closedBody", { date: formatDateTime(deleteAt, locale) }) : t("confirmBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {closed ? (
            <AlertDialogFooter>
              <AlertDialogCancel>{t("goHome")}</AlertDialogCancel>
            </AlertDialogFooter>
          ) : (
            <form className="space-y-4" onSubmit={onSubmit}>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="closeAccountPassword">{t("password")}</Label>
                <Input
                  id="closeAccountPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
              {error ? (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>{t("cancel")}</AlertDialogCancel>
                <Button type="submit" variant="destructive" disabled={isPending}>
                  {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  {t("confirm")}
                </Button>
              </AlertDialogFooter>
            </form>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
