"use client"

import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

/** `onRetry` must be `unstable_retry`: `reset` alone does not ask the server again. */
export function ErrorNotice({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("ErrorPage")

  return (
    <div
      role="alert"
      className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center"
    >
      <h2 className="text-xl font-semibold text-forest">{t("title")}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{t("body")}</p>
      <Button type="button" onClick={onRetry} className="bg-forest text-white hover:bg-forest/90">
        {t("retry")}
      </Button>
    </div>
  )
}
