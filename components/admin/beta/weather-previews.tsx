"use client"

import { useTranslations } from "next-intl"
import type { DayView, WeatherView } from "@/lib/clima/view"
import { cn } from "@/lib/utils"
import { PRIMARY, Tool, WeatherIcon } from "./beta-parts"

/** How two ideas of the draft would look with today's data. Nothing here is published or sent. */
export function WeatherPreviews({ weekend, day }: { weekend: WeatherView["weekend"]; day: DayView }) {
  const t = useTranslations("Panel.beta.homeBand")
  const tEmail = useTranslations("Panel.beta.emailPreview")

  return (
    <div className="space-y-12">
      {weekend.length > 0 && (
        <section className="space-y-5">
          <h3 className="font-title text-3xl leading-tight">{t("title")}</h3>
          <div className="flex flex-wrap items-center gap-8 rounded-2xl bg-forest px-6 py-10 text-white sm:px-9">
            <div className="min-w-0 flex-[1_1_16rem]">
              <h4 className="font-title text-4xl leading-[1.08]">{t("heading")}</h4>
              {/* Only a drawing of the button: the public page does not exist yet. */}
              <span aria-hidden="true" className={cn(PRIMARY, "mt-5 hover:bg-orange")}>{t("button")}</span>
            </div>
            <ul className="grid min-w-0 flex-[999_1_26rem] grid-cols-[repeat(auto-fit,minmax(min(10rem,100%),1fr))] gap-3.5">
              {weekend.map(({ date, name, icon, max, min, best }) => (
                <li key={date} className="rounded-xl bg-background p-4 text-foreground">
                  <p className="font-title text-xl leading-tight">{name}</p>
                  <div className="my-2.5 flex items-center justify-between text-forest">
                    <WeatherIcon name={icon} className="size-12" />
                    <p className="text-right">
                      <span className="block text-2xl font-semibold leading-tight tabular-nums">{max}</span>
                      <span className="text-[15px] text-muted-foreground">{t("atNight", { min })}</span>
                    </p>
                  </div>
                  <p className="border-t border-border pt-2.5 text-[15px] font-semibold">{best}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <Tool title={tEmail("title")} text={tEmail("text")}>
        <div className="max-w-xl overflow-hidden rounded-2xl border border-border bg-white">
          <p className="bg-forest px-7 py-5 font-brand text-xl text-white">El Higuerón</p>
          <div className="space-y-5 px-7 py-7">
            <div className="space-y-2">
              <h4 className="text-2xl font-bold leading-tight">{tEmail("subject", { day: day.short })}</h4>
              <p className="text-muted-foreground">{tEmail("hello", { day: day.short })}</p>
            </div>
            <dl className="grid grid-cols-3 gap-3 rounded-xl bg-beige px-5 py-4">
              {(["day", "night", "moon"] as const).map((key) => (
                <div key={key}>
                  <dt className="text-sm text-foreground/80">{tEmail(key)}</dt>
                  <dd className="text-xl font-bold tabular-nums sm:text-2xl">{day.email[key]}</dd>
                </div>
              ))}
            </dl>
            <p>{day.email.tip}</p>
            <div>
              <h5 className="font-bold">{tEmail("bring")}</h5>
              <ul className="mt-1 list-disc pl-5">
                {day.packing.slice(0, 4).map(({ title }) => <li key={title}>{title}</li>)}
              </ul>
            </div>
            <p className="border-t border-border pt-4 text-sm text-muted-foreground">{tEmail("footer")}</p>
          </div>
        </div>
      </Tool>
    </div>
  )
}
