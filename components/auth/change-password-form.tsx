"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { KeyRound, Loader2 } from "lucide-react"
import { PasswordFields, usePasswordErrors } from "@/components/auth/password-fields"
import { Button } from "@/components/ui/button"
import { runAction } from "@/lib/client/run-action"
import { completeForcedPasswordChange } from "@/lib/auth/actions"
import { navigateWithFullReload } from "@/lib/auth/full-reload-navigation"

export function ChangePasswordForm() {
  const t = useTranslations("ChangePassword")
  const tPage = useTranslations("ErrorPage")
  const locale = useLocale()
  const passwords = usePasswordErrors()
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
        completeForcedPasswordChange({
          currentPassword: String(form.get("currentPassword") ?? ""),
          newPassword: String(form.get("newPassword") ?? ""),
          locale,
        }),
      )

      if (!result.ok) {
        setError(result.error === "connection" ? tPage("connection") : passwords.explain(result.error))
        return
      }

      navigateWithFullReload(locale, result.redirectTo)
    })
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit}>
      <p className="text-sm text-muted-foreground">{t("description")}</p>

      <PasswordFields askCurrent />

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
          <KeyRound className="mr-2 h-4 w-4" />
        )}
        {t("submit")}
      </Button>
    </form>
  )
}
