"use client"

import { useMemo } from "react"
import { Check, Flag, Lock } from "lucide-react"
import { useTranslations } from "next-intl"
import { TopoPhoto } from "@/components/muro/topo-photo"
import { markLineAction } from "@/lib/beta/actions"
import { litRoutes, logStats, wallLines, type LogStatus } from "@/lib/beta/libreta"
import type { LogRow } from "@/lib/beta/queries"
import { GRADE_STYLES, gradeLevel, levelMarks } from "@/lib/grades"
import { cn } from "@/lib/utils"
import { FOCUS } from "./beta-parts"
import { IdeaError, useIdeaAction } from "./idea-parts"

/** Libreta de escalada: the lines the person did or wants to do, lit on the photo of the wall. */
export function LibretaPanel({ entries }: { entries: LogRow[] }) {
  const t = useTranslations("Panel.beta.ideas.libreta")
  const lines = useMemo(() => wallLines(), [])
  const stats = useMemo(() => logStats(entries, lines), [entries, lines])
  const lit = useMemo(() => litRoutes(entries), [entries])
  const { run, pending, error } = useIdeaAction()
  const statusOf = (value: string) => entries.find((entry) => entry.routeId === value)?.status ?? null

  function mark(routeId: string, current: LogStatus | null, wanted: LogStatus) {
    void run(() => markLineAction({ routeId, status: current === wanted ? "none" : wanted }))
  }

  const tiles = [
    { label: t("stats.done"), value: String(stats.done) },
    { label: t("stats.meters"), value: t("stats.metersValue", { meters: stats.meters }) },
    { label: t("stats.hardest"), value: stats.hardest ?? "–" },
    { label: t("stats.projects"), value: String(stats.projects) },
  ]

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="self-start lg:sticky lg:top-6">
        <TopoPhoto alt={t("photoAlt")} active={lit} sizes="(min-width: 1024px) 24rem, 100vw" />
        <p className="mt-3 text-sm text-muted-foreground">{lit.length > 0 ? t("photoLit", { count: lit.length }) : t("photoEmpty")}</p>
      </div>

      <div className="space-y-8">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map(({ label, value }) => (
            <div key={label} className="rounded-xl bg-beige/60 px-4 py-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="libreta-lines" className="space-y-3">
          <h3 id="libreta-lines" className="font-title text-2xl">{t("linesTitle")}</h3>
          <IdeaError error={error} />
          <ul className="divide-y divide-forest/15 rounded-xl border border-forest/20 bg-white">
            {lines.map((line) => {
              const status = statusOf(line.value)
              const level = gradeLevel(line.grade)
              return (
                <li key={line.value} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <span className="w-8 text-lg font-semibold tabular-nums">{line.number}</span>
                  <span className={cn("inline-flex min-w-20 items-center justify-center gap-1 rounded-lg border px-2 py-1 text-sm font-semibold", GRADE_STYLES[level].chip)}>
                    {line.grade}
                    <span aria-hidden="true" className="text-xs">{levelMarks(level)}</span>
                  </span>
                  <span className="min-w-12 text-sm text-muted-foreground tabular-nums">{line.meters === null ? "–" : `${line.meters} m`}</span>
                  <span className="ml-auto flex gap-2">
                    <button
                      type="button"
                      aria-pressed={status === "done"}
                      disabled={pending || line.open}
                      onClick={() => mark(line.value, status, "done")}
                      className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60", FOCUS, status === "done" ? "border-forest bg-forest text-white" : "border-forest/30 bg-white text-forest hover:bg-beige/50")}
                    >
                      {line.open ? <Lock aria-hidden="true" className="size-4" /> : <Check aria-hidden="true" className="size-4" />}
                      {line.open ? t("openRoute") : t("didIt")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={status === "project"}
                      disabled={pending}
                      onClick={() => mark(line.value, status, "project")}
                      className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60", FOCUS, status === "project" ? "border-orange-dark bg-orange text-white" : "border-forest/30 bg-white text-forest hover:bg-beige/50")}
                    >
                      <Flag aria-hidden="true" className="size-4" />
                      {t("project")}
                    </button>
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="text-sm text-muted-foreground">{t("note")}</p>
        </section>

        <section aria-labelledby="libreta-stamps" className="space-y-3">
          <h3 id="libreta-stamps" className="font-title text-2xl">{t("stampsTitle")}</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {stats.stamps.map((stamp) => (
              <li key={stamp.id} className={cn("flex items-center gap-3 rounded-xl border px-4 py-3", stamp.earned ? "border-forest bg-forest text-white" : "border-dashed border-forest/40 bg-white")}>
                <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-full border", stamp.earned ? "border-white/60 bg-white/15" : "border-forest/30")}>
                  {stamp.earned ? <Check className="size-5" /> : <span className="text-xs tabular-nums">{stamp.have}/{stamp.need}</span>}
                </span>
                <span>
                  <span className="block font-semibold">{t(`stamps.${stamp.id}.name`)}</span>
                  <span className={cn("block text-sm", stamp.earned ? "text-white/85" : "text-muted-foreground")}>
                    {stamp.earned ? t("earned") : t(`stamps.${stamp.id}.hint`)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
