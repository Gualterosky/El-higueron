"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Loader2, ShieldCheck } from "lucide-react"
import { PhoneCodeCard } from "@/components/auth/phone-code-card"
import { Button } from "@/components/ui/button"
import { useRouter } from "@/i18n/navigation"
import { requestAccountPhoneCode } from "@/lib/auth/phone-actions"
import type { PhoneNotice } from "@/lib/auth/phone-notice"
import { runAction } from "@/lib/client/run-action"
import { formatPhoneDisplay } from "@/lib/contacts/normalize"

/**
 * The state of the account's phone (system_architecture.md 35), in /cuenta and in
 * "My profile". `onChangePhone`: in "My profile", opens the form to type another phone.
 */
export function PhoneVerificationNotice({
  notice,
  onChangePhone,
}: {
  notice: PhoneNotice
  onChangePhone?: () => void
}) {
  const t = useTranslations("Cuenta.phone")
  const locale = useLocale()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function askAgain() {
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => requestAccountPhoneCode({ locale }))
      if (result.ok) {
        router.refresh()
        return
      }
      const known = ["rate_limited", "pending", "own_pending", "connection"] as const
      const key = (known as readonly string[]).includes(result.error) ? result.error : "failed"
      setError(t(`errors.${key as (typeof known)[number] | "failed"}`))
    })
  }

  const verifyButton = (
    <Button type="button" disabled={isPending} onClick={askAgain} className="bg-forest text-white hover:bg-forest/90">
      {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {notice.kind === "rejected" ? t("retry") : t("verify")}
    </Button>
  )

  return (
    <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-4 text-sm">
      {notice.kind === "pending" ? (
        <>
          <p className="flex items-center gap-2 font-medium text-amber-900">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            {notice.purpose === "perfil"
              ? t("pendingNewPhone", { phone: formatPhoneDisplay(notice.view.phone) })
              : t("pendingTitle")}
          </p>
          <p className="text-amber-900">{notice.purpose === "perfil" ? t("pendingNewPhoneText") : t("pendingText")}</p>
          <div className="max-w-sm rounded-xl bg-white p-4">
            <PhoneCodeCard view={notice.view} />
          </div>
        </>
      ) : notice.kind === "rejected" ? (
        <>
          <p className="font-medium text-amber-900">
            {t("rejectedTitle", { phone: formatPhoneDisplay(notice.phone) })}
          </p>
          {notice.reason ? <p className="text-amber-900">{t(`reasons.${notice.reason as "other"}`)}</p> : null}
          {notice.purpose === "perfil" ? (
            onChangePhone ? (
              <Button type="button" variant="outline" onClick={onChangePhone}>
                {t("changePhone")}
              </Button>
            ) : null
          ) : (
            verifyButton
          )}
        </>
      ) : (
        <>
          <p className="font-medium text-amber-900">
            {t("unverifiedTitle", { phone: formatPhoneDisplay(notice.phone) })}
          </p>
          <p className="text-amber-900">{t("unverifiedText")}</p>
          {verifyButton}
        </>
      )}

      {error ? (
        <p className="text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
