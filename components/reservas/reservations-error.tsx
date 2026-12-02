"use client"

import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

export default function ReservationsError({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  const t = useTranslations("Panel.reservations")
  return (
    <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-6">
      <h2 className="text-lg font-semibold text-destructive">{t("loadErrorTitle")}</h2>
      <p>{t("loadErrorBody")}</p>
      <Button type="button" onClick={unstable_retry} variant="outline">{t("retryLoad")}</Button>
    </div>
  )
}
