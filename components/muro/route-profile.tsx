"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { boltHeights } from "@/lib/muro/profile"
import { cn } from "@/lib/utils"

type Props = {
  name: string
  /** Height as the catalog writes it ("12m", "8-16m"), for the label. */
  heightLabel: string
  /** Metres of the route (the tallest line if it has several) or null when not defined. */
  meters: number | null
  /** Number of bolts or null when not defined. */
  anchors: number | null
  /** Height of the tallest route of the wall: the scale of the drawing. */
  maxMeters: number
}

/** Route drawn to scale next to the tallest one of the wall, with its bolts as points that can
 *  be touched. Bolt heights are approximate (lib/muro/profile.ts) and the page says so. */
export function RouteProfile({ name, heightLabel, meters, anchors, maxMeters }: Props) {
  const t = useTranslations("MuroRoute.profile")
  const [active, setActive] = useState<number | null>(null)

  const bolts = meters && anchors ? boltHeights(anchors, meters) : []
  const routePercent = meters ? (meters / maxMeters) * 100 : 0
  const ticks = Array.from({ length: Math.floor(maxMeters / 10) }, (_, index) => (index + 1) * 10)
  const current = active !== null ? bolts[active] : null

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{t("title")}</p>

      <div className="mt-4 flex gap-5">
        <div
          role="group"
          aria-label={t("scaleAria", { name, height: heightLabel })}
          className="relative h-72 w-24 shrink-0"
        >
          {ticks.map((tick) => (
            <div
              key={tick}
              aria-hidden="true"
              className="absolute left-0 right-0 flex items-center gap-1.5 text-[11px] text-muted-foreground"
              style={{ bottom: `${(tick / maxMeters) * 100}%` }}
            >
              <span className="w-9 text-right">{t("metersShort", { m: tick })}</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          ))}
          {/* tallest route of the wall */}
          <span aria-hidden="true" className="absolute bottom-0 right-6 top-0 w-0.5 rounded-full bg-border" />
          {/* this route */}
          {meters ? (
            <span
              aria-hidden="true"
              className="absolute bottom-0 right-[1.4rem] w-1.5 rounded-full bg-forest"
              style={{ height: `${routePercent}%` }}
            />
          ) : null}
          {bolts.map((height, index) => (
            <button
              key={index}
              type="button"
              aria-label={t("boltAria", { n: index + 1, total: bolts.length, meters: Math.round(height) })}
              aria-pressed={active === index}
              onClick={() => setActive(active === index ? null : index)}
              onFocus={() => setActive(index)}
              className={cn(
                "absolute right-[1.3rem] h-3 w-3 translate-y-1/2 rounded-full border-2 border-forest bg-card transition-transform after:absolute after:-inset-2 hover:scale-125 motion-reduce:transform-none",
                active === index && "scale-125 border-orange bg-orange",
              )}
              style={{ bottom: `${(height / maxMeters) * 100}%` }}
            />
          ))}
          <span aria-hidden="true" className="absolute -bottom-1 left-10 right-0 h-1 rounded-full bg-forest/30" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-4" aria-live="polite">
          <div>
            <p className="font-title text-3xl text-forest">{heightLabel}</p>
            <p className="text-sm text-muted-foreground">
              {anchors ? t("bolts", { count: anchors }) : t("boltsPending")}
            </p>
          </div>
          <div className="min-h-14 text-sm">
            {active !== null && current !== null ? (
              <>
                <p className="font-semibold text-foreground">{t("bolt", { n: active + 1, total: bolts.length })}</p>
                <p className="text-muted-foreground">{t("approx", { meters: Math.round(current * 10) / 10 })}</p>
              </>
            ) : bolts.length > 0 ? (
              <p className="text-muted-foreground">{t("pick")}</p>
            ) : null}
          </div>
        </div>
      </div>

      <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        {t("note", { max: maxMeters })}
      </p>
    </div>
  )
}
