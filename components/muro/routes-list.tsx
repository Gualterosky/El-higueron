"use client"

import { useState, ViewTransition } from "react"
import { useTranslations } from "next-intl"
import { ArrowRight } from "lucide-react"
import { GradeBadge, GradeLegend } from "@/components/grades/grade-badge"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { DIFFICULTY_LEVELS, GRADE_STYLES, routeLevel, type GradeLevel } from "@/lib/grades"
import { getMuroRoutePath } from "@/lib/muro/routes"
import { routeNameTransition } from "@/lib/muro/view-transition"
import { cn } from "@/lib/utils"

export type RouteRow = {
  id: string
  name: string
  level: string
  height: string
}

/** Wall grade range of each level, as written under the bars of the chart. */
const LEVEL_RANGE: Record<GradeLevel, string> = {
  1: "5.9",
  2: "5.10",
  3: "5.11",
  4: "5.12",
  5: "5.13",
  project: "",
}

const BAR_UNIT_PX = 20

/** Routes of the wall: a chart of how many there are at each difficulty (it filters the list) and
 *  the list itself, every grade on its colour (system_architecture.md, section 40). */
export function RoutesList({ routes }: { routes: RouteRow[] }) {
  const t = useTranslations("Muro.routes")
  const tGrades = useTranslations("Grades")
  const [selected, setSelected] = useState<GradeLevel | null>(null)

  const rows = routes.map((route, index) => ({
    ...route,
    number: index + 1,
    gradeLevel: routeLevel(route.level),
  }))
  const levels: GradeLevel[] = [...DIFFICULTY_LEVELS, "project"]
  const counts = new Map(levels.map((level) => [level, rows.filter((row) => row.gradeLevel === level).length]))
  const visible = rows.filter((row) => selected === null || row.gradeLevel === selected)
  const tallest = Math.max(...counts.values(), 1)

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-10">
        <div
          role="group"
          aria-label={t("filterLabel")}
          className="mx-auto flex h-52 max-w-2xl items-end justify-center gap-2 sm:gap-4"
        >
          {levels.map((level) => {
            const count = counts.get(level) ?? 0
            const active = selected === level
            const name = tGrades(level === "project" ? "project" : `levels.${level}`)
            return (
              <button
                key={level}
                type="button"
                disabled={count === 0}
                aria-pressed={active}
                aria-label={`${name}: ${t("count", { count })}`}
                onClick={() => setSelected(active ? null : level)}
                className={cn(
                  "group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 rounded-lg px-1 pb-1 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:cursor-not-allowed disabled:opacity-30",
                  selected !== null && !active && "opacity-45 hover:opacity-100",
                )}
              >
                <span className="text-sm font-semibold text-foreground">{count}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "w-full rounded-t-lg transition-transform group-hover:-translate-y-0.5 motion-reduce:transform-none",
                    GRADE_STYLES[level].fill,
                    active && "ring-2 ring-forest ring-offset-2",
                  )}
                  style={{ height: `${Math.max(count, 0.4) * BAR_UNIT_PX * (tallest > 6 ? 6 / tallest : 1)}px` }}
                />
                <span className="text-xs font-semibold text-foreground">{LEVEL_RANGE[level] || tGrades("project")}</span>
                <span className="hidden h-8 text-center text-[11px] leading-tight text-muted-foreground sm:block">
                  {level === "project" ? "" : name}
                </span>
              </button>
            )
          })}
        </div>
        <div className="mt-4 flex flex-col items-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">{tGrades("legendHint")}</p>
          <GradeLegend className="justify-center" />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-center gap-3">
        <p role="status" className="text-center text-sm text-muted-foreground">
          {t("count", { count: visible.length })}
        </p>
        {selected !== null ? (
          <Button type="button" variant="outline" size="sm" className="border-forest text-forest hover:bg-forest hover:text-white" onClick={() => setSelected(null)}>
            {t("filterAll")}
          </Button>
        ) : null}
      </div>

      <ul className="border-t border-border">
        {visible.map((route) => (
          <li key={route.id} className="border-b border-border">
            <Link
              href={getMuroRoutePath(route.id)}
              className="group grid grid-cols-[2.75rem_1fr_auto] items-center gap-x-4 px-2 py-5 transition-colors hover:bg-beige/60 sm:grid-cols-[4rem_1fr_9rem_6rem_1.5rem] sm:px-4 sm:py-6"
            >
              <span aria-hidden="true" className="font-title text-3xl text-forest/60 transition-colors group-hover:text-forest sm:text-4xl">
                {String(route.number).padStart(2, "0")}
              </span>
              {/* Travels to the title of the route page (system_architecture.md, section 31). */}
              <ViewTransition name={routeNameTransition(route.id)} share="morph" default="none">
                <span className="font-title text-xl text-foreground sm:text-2xl">{route.name}</span>
              </ViewTransition>
              <span className="flex justify-end sm:justify-start">
                <span className="sr-only">{t("levelLabel")}: </span>
                <GradeBadge grade={route.level} level={route.gradeLevel} />
              </span>
              <span className="col-start-2 text-sm text-muted-foreground sm:col-start-auto sm:text-base">
                <span className="sr-only">{t("heightLabel")}: </span>
                {route.height}
              </span>
              <ArrowRight
                aria-hidden="true"
                className="hidden h-5 w-5 text-forest transition-transform group-hover:translate-x-1 motion-reduce:transform-none sm:block"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
