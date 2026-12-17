"use client"

import { useTranslations } from "next-intl"
import { BetaHeader } from "./beta-parts"

/** First visit ever and MET Norway is down: there is nothing true to show yet. */
export function NoForecast({ title, text }: { title: "weather" | "gaque" | "full"; text: string }) {
  const t = useTranslations("Panel.beta")
  return (
    <div className="space-y-6">
      <BetaHeader
        title={title !== "weather" ? t(`${title}.title`) : t.rich("weather.title", { brand: (chunks) => <span className="font-brand">{chunks}</span> })}
        lead={t(`${title}.lead`)}
      />
      <p role="status" className="rounded-xl bg-beige/60 px-5 py-4">{text}</p>
    </div>
  )
}
