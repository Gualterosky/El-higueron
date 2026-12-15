"use client"

import { useRef, useState, ViewTransition, type PointerEvent } from "react"
import { useTranslations } from "next-intl"
import { ArrowRight, MapPin, X } from "lucide-react"
import { GradeBadge } from "@/components/grades/grade-badge"
import { TopoPhoto } from "@/components/muro/topo-photo"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { DIFFICULTY_LEVELS, GRADE_STYLES, routeLevel, type GradeLevel } from "@/lib/grades"
import { getMuroRoutePath } from "@/lib/muro/routes"
import { topoBase, topoLineColor, topoNumberColor, TOPO_PHOTO } from "@/lib/muro/topo"
import { routeNameTransition } from "@/lib/muro/view-transition"
import { cn } from "@/lib/utils"

export type RouteRow = {
  id: string
  name: string
  level: string
  height: string
}

/** Wall grade range of each level, as written under the bars of the filter. */
const LEVEL_RANGE: Record<GradeLevel, string> = {
  1: "≤ 5.10a",
  2: "5.10b–5.11",
  3: "≥ 5.12",
  project: "",
}

const LEVELS: GradeLevel[] = [...DIFFICULTY_LEVELS, "project"]
const TALLEST_BAR_PX = 72

/** Number of a route on the color its box has in the photo. */
function RouteNumber({ id, number }: { id: string; number: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-grade-project-border font-title text-lg"
      style={{ backgroundColor: topoLineColor(id), color: topoNumberColor(id) }}
    >
      {number}
    </span>
  )
}

/** The wall and its routes together (system_architecture.md, section 40.3). What is lit on the
 *  wall: the route under the pointer; if none, the one that was chosen; if none, every route of the
 *  level of the filter. */
export function WallExplorer({ routes }: { routes: RouteRow[] }) {
  const t = useTranslations("Muro.routes")
  const tGrades = useTranslations("Grades")
  const wallRef = useRef<HTMLDivElement>(null)
  const [level, setLevel] = useState<GradeLevel | null>(null)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [pointedId, setPointedId] = useState<string | null>(null)

  const rows = routes.map((route, index) => ({
    ...route,
    number: index + 1,
    gradeLevel: routeLevel(route.level),
  }))
  const visible = level === null ? rows : rows.filter((row) => row.gradeLevel === level)
  const count = (value: GradeLevel) => rows.filter((row) => row.gradeLevel === value).length
  const tallest = Math.max(...LEVELS.map(count), 1)
  const current = rows.find((row) => row.id === (pointedId ?? chosenId)) ?? null
  const lit = current ? [current] : level === null ? [] : visible

  // A finger also "enters" the row it touches or scrolls over; only a mouse points.
  const point = (id: string) => (event: PointerEvent) => {
    if (event.pointerType === "mouse") setPointedId(id)
  }
  const stopPointing = () => setPointedId(null)

  function filterBy(value: GradeLevel | null) {
    setLevel(value)
    setChosenId(null)
  }

  function chooseOnWall(id: string) {
    setChosenId(id === chosenId ? null : id)
    if (rows.find((row) => row.id === id)?.gradeLevel !== level) setLevel(null)
  }

  function showFromList(id: string) {
    const choosing = id !== chosenId
    setChosenId(choosing ? id : null)
    // On a phone the wall is above the list: take the visitor to it.
    if (choosing && !window.matchMedia("(min-width: 1024px)").matches) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      wallRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" })
    }
  }

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      <div className="lg:col-start-2 lg:row-start-1">
        <div role="group" aria-label={t("filterLabel")} className="grid grid-cols-4 items-end gap-2 sm:gap-4">
          {LEVELS.map((value) => {
            const total = count(value)
            const active = level === value
            const name = tGrades(value === "project" ? "project" : `levels.${value}`)
            return (
              <button
                key={value}
                type="button"
                disabled={total === 0}
                aria-pressed={active}
                aria-label={`${name}: ${t("count", { count: total })}`}
                onClick={() => filterBy(active ? null : value)}
                className={cn(
                  "group flex min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-1 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:cursor-not-allowed disabled:opacity-30",
                  level !== null && !active && "opacity-45 hover:opacity-100",
                )}
              >
                <span className="text-sm font-semibold text-foreground">{total}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "w-full rounded-t-lg transition-transform group-hover:-translate-y-0.5 motion-reduce:transform-none",
                    GRADE_STYLES[value].fill,
                    active && "ring-2 ring-forest ring-offset-2",
                  )}
                  style={{ height: `${(Math.max(total, 0.5) / tallest) * TALLEST_BAR_PX}px` }}
                />
                <span className="text-center text-xs font-semibold leading-tight text-foreground sm:text-sm">{name}</span>
                <span className="h-4 text-center text-[11px] leading-tight text-muted-foreground">{LEVEL_RANGE[value]}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground lg:text-left">{t("filterHint")}</p>
      </div>

      <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
        {/* Stays in sight while the list moves. Its width follows the height of the screen, so the
            whole wall and its card fit on a small laptop. */}
        <div
          ref={wallRef}
          className="mx-auto max-w-md scroll-mt-24 lg:sticky lg:top-24 lg:max-w-[min(26rem,calc((100svh-15rem)*0.7876))]"
        >
          <TopoPhoto
            alt={t("wallAlt")}
            active={lit}
            sizes="(min-width: 1024px) 26rem, (min-width: 480px) 28rem, 100vw"
            className="w-full shadow-md"
          >
            {rows.map((row) => {
              const base = topoBase(row.id)
              if (!base) return null
              return (
                <button
                  key={row.id}
                  type="button"
                  aria-label={t("selectRoute", { number: row.number, name: row.name })}
                  aria-pressed={row.id === chosenId}
                  onClick={() => chooseOnWall(row.id)}
                  onPointerEnter={point(row.id)}
                  onPointerLeave={stopPointing}
                  className="absolute h-[7%] w-[5.6%] -translate-x-1/2 -translate-y-1/2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
                  style={{
                    left: `${(base[0] / TOPO_PHOTO.width) * 100}%`,
                    top: `${(base[1] / TOPO_PHOTO.height) * 100}%`,
                  }}
                />
              )
            })}
          </TopoPhoto>

          <div className="mt-3 flex min-h-[4.75rem] items-center gap-3 rounded-xl border border-border bg-beige/60 px-4 py-3">
            {current ? (
              <>
                <RouteNumber id={current.id} number={current.number} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-title text-xl leading-tight text-forest">{current.name}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {current.level} · {current.height}
                  </p>
                </div>
                <Button asChild size="sm" className="bg-orange text-white hover:bg-orange-dark">
                  <Link href={getMuroRoutePath(current.id)}>{t("seeRoute")}</Link>
                </Button>
                {chosenId ? (
                  <button
                    type="button"
                    aria-label={t("clear")}
                    onClick={() => setChosenId(null)}
                    className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-forest/10 focus-visible:outline-2 focus-visible:outline-forest"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t("empty")}</p>
            )}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("approx")}</p>
        </div>
      </div>

      <div className="lg:col-start-2 lg:row-start-2">
        <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
          <p role="status" className="text-sm text-muted-foreground">
            {t("count", { count: visible.length })}
          </p>
          {level !== null ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-forest text-forest hover:bg-forest hover:text-white"
              onClick={() => filterBy(null)}
            >
              {t("filterAll")}
            </Button>
          ) : null}
        </div>

        <ul className="border-t border-border" onPointerLeave={stopPointing}>
          {visible.map((row) => (
            <li
              key={row.id}
              onPointerEnter={point(row.id)}
              className={cn(
                "flex items-center gap-1 border-b border-border transition-colors",
                current?.id === row.id && "bg-beige/60",
              )}
            >
              <Link
                href={getMuroRoutePath(row.id)}
                onFocus={() => setPointedId(row.id)}
                onBlur={stopPointing}
                className="group flex min-w-0 flex-1 items-center gap-4 py-3 pl-2 focus-visible:outline-2 focus-visible:outline-forest"
              >
                <RouteNumber id={row.id} number={row.number} />
                <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
                  {/* Travels to the title of the route page (system_architecture.md, section 31). */}
                  <ViewTransition name={routeNameTransition(row.id)} share="morph" default="none">
                    <span className="font-title text-xl leading-tight text-foreground group-hover:text-forest sm:flex-1">
                      {row.name}
                    </span>
                  </ViewTransition>
                  <span className="flex items-center gap-3">
                    <span className="sr-only">{t("levelLabel")}: </span>
                    <GradeBadge grade={row.level} level={row.gradeLevel} />
                    <span className="w-14 text-sm text-muted-foreground">
                      <span className="sr-only">{t("heightLabel")}: </span>
                      {row.height}
                    </span>
                  </span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="hidden h-5 w-5 shrink-0 text-forest transition-transform group-hover:translate-x-1 motion-reduce:transform-none sm:block"
                />
              </Link>
              <button
                type="button"
                aria-label={t("selectRoute", { number: row.number, name: row.name })}
                aria-pressed={row.id === chosenId}
                title={t("showOnWall")}
                onClick={() => showFromList(row.id)}
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-forest",
                  row.id === chosenId ? "bg-forest text-white" : "text-forest hover:bg-forest/10",
                )}
              >
                <MapPin aria-hidden="true" className="h-5 w-5" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
