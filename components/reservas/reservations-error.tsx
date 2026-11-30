"use client"

import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

export default function ReservationsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("Panel.reservations")
  return (
    <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-6">
      <h2 className="text-lg font-semibold text-destructive">{t("loadErrorTitle")}</h2>
      <p>{t("loadErrorBody")}</p>
      <Button type="button" onClick={reset} variant="outline">{t("retryLoad")}</Button>
    </div>
  )
}
