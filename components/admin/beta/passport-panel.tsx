"use client"

import { Mountain } from "lucide-react"
import { useTranslations } from "next-intl"
import type { PassportRow } from "@/lib/beta/ops-queries"
import { PASSPORT_LEVELS, passportLevel, passportStamps } from "@/lib/beta/content"
import { cn } from "@/lib/utils"

type Props = { mine: PassportRow | null; board: PassportRow[] }

function LevelText({ nights }: { nights: number }) {
  const t = useTranslations("Panel.beta.ideas.passport")
  const { current, next } = passportLevel(nights)
  return (
    <>
      {current ? t(`levels.${current}`) : t("noLevel")}
      {next ? ` · ${t("toNext", { missing: next.missing, level: t(`levels.${next.key}`) })}` : ""}
    </>
  )
}

/** Pasaporte de noches: finished camping stays turned into stamps and levels. The team decides what each level earns. */
export function PassportPanel({ mine, board }: Props) {
  const t = useTranslations("Panel.beta.ideas.passport")
  const nights = mine?.nights ?? 0

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <section aria-labelledby="passport-mine" className="space-y-5 rounded-2xl border border-forest/20 bg-white p-5">
        <h3 id="passport-mine" className="font-title text-2xl">{t("mineTitle")}</h3>
        <ol className="grid grid-cols-4 gap-3 sm:grid-cols-6">
          {Array.from({ length: passportStamps(nights) }, (_, index) => {
            const earned = index < nights
            return (
              <li key={index} className={cn("grid justify-items-center gap-1 text-center text-xs", !earned && "opacity-40")}>
                <span aria-hidden="true" className={cn("grid size-14 place-items-center rounded-full border-2", earned ? "border-orange text-forest" : "border-dashed border-forest/60 text-forest/60")}>
                  <Mountain className="size-7" />
                </span>
                <span>{t("night", { number: index + 1 })}<span className="sr-only"> — {earned ? t("stamped") : t("pending")}</span></span>
              </li>
            )
          })}
        </ol>
        <p aria-live="polite" className="text-lg font-semibold">{t("count", { count: nights })} · <LevelText nights={nights} /></p>
        <p className="text-sm text-muted-foreground">{t("rule")}</p>
        <ul className="flex flex-wrap gap-2">
          {PASSPORT_LEVELS.map((level) => (
            <li key={level.key} className={cn("rounded-full border px-3 py-1.5 text-sm font-semibold", nights >= level.nights ? "border-forest bg-forest text-white" : "border-forest/30 text-forest")}>
              {t(`levels.${level.key}`)} · {level.nights}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="passport-board" className="space-y-3">
        <h3 id="passport-board" className="font-title text-2xl">{t("boardTitle")}</h3>
        <p className="text-muted-foreground">{t("boardText")}</p>
        {board.length === 0 ? (
          <p className="rounded-xl border border-dashed border-forest/30 px-4 py-6 text-center text-muted-foreground">{t("boardEmpty")}</p>
        ) : (
          <ol className="space-y-2">
            {board.map((row) => (
              <li key={row.userId} className="rounded-xl border border-forest/20 bg-white px-4 py-3">
                <p className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="break-words font-semibold">{row.name}</span>
                  <span className="tabular-nums">{t("boardRow", { nights: row.nights, stays: row.stays })}</span>
                </p>
                <p className="text-sm text-muted-foreground"><LevelText nights={row.nights} /></p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
