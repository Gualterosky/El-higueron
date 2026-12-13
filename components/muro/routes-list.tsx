"use client"

import { useState, ViewTransition } from "react"
import { useTranslations } from "next-intl"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { routeGrades } from "@/lib/muro/route-grades"
import { getMuroRoutePath } from "@/lib/muro/routes"
import { routeNameTransition } from "@/lib/muro/view-transition"

export type RouteRow = {
  id: string
  name: string
  level: string
  height: string
}

/** Routes of the wall as rows, with a filter by grade. */
export function RoutesList({ routes }: { routes: RouteRow[] }) {
  const t = useTranslations("Muro.routes")
  const [grade, setGrade] = useState<string | null>(null)

  const grades = [...new Set(routes.flatMap((route) => routeGrades(route.level)))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  )
  const rows = routes
    .map((route, index) => ({ ...route, number: index + 1 }))
    .filter((route) => grade === null || routeGrades(route.level).includes(grade))

  return (
    <div className="mx-auto max-w-5xl">
      <div role="group" aria-label={t("filterLabel")} className="mb-8 flex flex-wrap justify-center gap-2">
        {[null, ...grades].map((option) => (
          <Button
            key={option ?? "all"}
            type="button"
            variant={grade === option ? "default" : "outline"}
            aria-pressed={grade === option}
            className={
              grade === option
                ? "bg-forest text-white hover:bg-forest-light"
                : "border-forest text-forest hover:bg-forest hover:text-white"
            }
            onClick={() => setGrade(option)}
          >
            {option ?? t("filterAll")}
          </Button>
        ))}
      </div>
      <p role="status" className="mb-4 text-center text-sm text-muted-foreground">
        {t("count", { count: rows.length })}
      </p>

      <ul className="border-t border-border">
        {rows.map((route) => (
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
              <span className="text-right font-semibold text-forest sm:text-left">
                <span className="sr-only">{t("levelLabel")}: </span>
                {route.level}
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
