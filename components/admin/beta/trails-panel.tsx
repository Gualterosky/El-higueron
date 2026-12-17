"use client"

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { createTrailAction, deleteTrailAction } from "@/lib/beta/content-actions"
import type { TrailRow } from "@/lib/beta/content-queries"
import {
  DIFFICULTIES,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  estimateMinutes,
  parseGpx,
  profilePoints,
  routePath,
  simplify,
  trackStats,
  type Difficulty,
  type TrackPoint,
} from "@/lib/beta/trail"
import { cn } from "@/lib/utils"
import { Choice, PRIMARY, SECONDARY } from "./beta-parts"
import { FIELD, IdeaError, useIdeaAction } from "./idea-parts"

const MAP = { width: 600, height: 340 }
const PROFILE = { width: 520, height: 80 }

function duration(t: ReturnType<typeof useTranslations>, minutes: number) {
  return minutes < 60 ? t("min", { count: minutes }) : t("hourMin", { hours: Math.floor(minutes / 60), minutes: minutes % 60 })
}

const km = (meters: number) => (meters / 1000).toFixed(1)

/** The route and the elevation profile of a track. */
function TrailDrawing({ points, label }: { points: TrackPoint[]; label: string }) {
  const t = useTranslations("Panel.beta.ideas.trails")
  const route = useMemo(() => (points.length >= 2 ? routePath(points, MAP.width, MAP.height) : null), [points])
  const profile = useMemo(() => (points.length >= 2 ? profilePoints(points, PROFILE.width, PROFILE.height) : ""), [points])
  if (!route) return <p className="rounded-xl border border-dashed border-forest/30 px-4 py-6 text-center text-muted-foreground">{t("noTrack")}</p>
  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${MAP.width} ${MAP.height}`} role="img" aria-label={label} className="w-full rounded-xl bg-[#e9e3cf]">
        <path d={route.d} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <path d={route.d} fill="none" stroke="#1d3a2a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={route.start[0]} cy={route.start[1]} r="9" fill="#e9692c" stroke="#fff" strokeWidth="3" />
        <circle cx={route.end[0]} cy={route.end[1]} r="9" fill="#1d3a2a" stroke="#fff" strokeWidth="3" />
      </svg>
      {profile ? (
        <svg viewBox={`0 0 ${PROFILE.width} ${PROFILE.height}`} role="img" aria-label={t("profileLabel")} className="w-full rounded-xl bg-white">
          <polyline points={profile} fill="none" stroke="#2d5a3d" strokeWidth="3" strokeLinejoin="round" />
        </svg>
      ) : null}
    </div>
  )
}

/** Caminatas cortas con mapa: the team loads the GPX of each walk and the page draws it and measures it. */
export function TrailsPanel({ trails }: { trails: TrailRow[] }) {
  const t = useTranslations("Panel.beta.ideas.trails")
  const { run, pending, error } = useIdeaAction()
  const [selectedId, setSelectedId] = useState(trails[0]?.id ?? "")
  const selected = trails.find((trail) => trail.id === selectedId) ?? trails[0]

  const [name, setName] = useState("")
  const [difficulty, setDifficulty] = useState<Difficulty>("easy")
  const [notes, setNotes] = useState("")
  const [minutesText, setMinutesText] = useState("")
  const [points, setPoints] = useState<TrackPoint[]>([])
  const [fileProblem, setFileProblem] = useState<"empty" | "noElevation" | null>(null)

  const stats = useMemo(() => (points.length >= 2 ? trackStats(points) : null), [points])

  async function readFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    setFileProblem(null)
    setPoints([])
    if (!file) return
    const parsed = parseGpx(await file.text())
    if (parsed.points.length < 2) {
      setFileProblem("empty")
      return
    }
    if (!parsed.hasElevation) setFileProblem("noElevation")
    setPoints(simplify(parsed.points))
  }

  async function create(event: React.FormEvent) {
    event.preventDefault()
    const typed = minutesText.trim() === "" ? null : Number(minutesText)
    const result = await run(() => createTrailAction({ name, difficulty, notes, points, minutes: typed }))
    if (result?.ok) {
      setName("")
      setNotes("")
      setMinutesText("")
      setPoints([])
      setFileProblem(null)
    }
  }

  return (
    <div className="space-y-8">
      {trails.length === 0 || !selected ? (
        <p className="rounded-xl border border-dashed border-forest/30 px-4 py-8 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <section aria-labelledby="trail-selected" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="space-y-4">
            <div role="group" aria-label={t("listLabel")} className="flex flex-wrap gap-2">
              {trails.map((trail) => (
                <Choice key={trail.id} active={trail.id === selected.id} onClick={() => setSelectedId(trail.id)}>{trail.name}</Choice>
              ))}
            </div>
            <TrailDrawing points={selected.points as TrackPoint[]} label={t("mapLabel", { name: selected.name })} />
          </div>
          <div className="space-y-4">
            <h3 id="trail-selected" className="break-words font-title text-3xl leading-tight">{selected.name}</h3>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
              <div><dt className="text-sm text-muted-foreground">{t("time")}</dt><dd className="text-2xl font-semibold tabular-nums">{duration(t, selected.minutes)}</dd></div>
              <div><dt className="text-sm text-muted-foreground">{t("distance")}</dt><dd className="text-2xl font-semibold tabular-nums">{t("km", { value: km(selected.distanceM) })}</dd></div>
              <div><dt className="text-sm text-muted-foreground">{t("gain")}</dt><dd className="text-2xl font-semibold tabular-nums">{t("meters", { count: selected.gainM })}</dd></div>
              <div><dt className="text-sm text-muted-foreground">{t("difficultyLabel")}</dt><dd className="text-2xl font-semibold">{t(`difficulty.${selected.difficulty}`)}</dd></div>
            </dl>
            {selected.notes ? <p className="whitespace-pre-line break-words">{selected.notes}</p> : null}
            <button type="button" disabled={pending} onClick={() => void run(() => deleteTrailAction(selected.id))} className={SECONDARY}>{t("delete")}</button>
          </div>
        </section>
      )}

      <form onSubmit={create} className="space-y-4 rounded-xl border border-forest/20 bg-white p-4 sm:p-5">
        <h3 className="font-title text-2xl">{t("addTitle")}</h3>
        <p className="max-w-2xl text-muted-foreground">{t("addText")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="trail-name" className="text-sm font-semibold">{t("name")}</label>
            <input id="trail-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_NAME_LENGTH} autoComplete="off" className={FIELD} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="trail-file" className="text-sm font-semibold">{t("file")}</label>
            <input id="trail-file" type="file" accept=".gpx,application/gpx+xml,text/xml" onChange={(event) => void readFile(event)} className={cn(FIELD, "py-2")} />
          </div>
        </div>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-sm font-semibold">{t("difficultyLabel")}</legend>
          {DIFFICULTIES.map((value) => (
            <Choice key={value} active={difficulty === value} onClick={() => setDifficulty(value)}>{t(`difficulty.${value}`)}</Choice>
          ))}
        </fieldset>
        <div className="space-y-1.5">
          <label htmlFor="trail-notes" className="text-sm font-semibold">{t("notes")}</label>
          <textarea id="trail-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={MAX_NOTES_LENGTH} rows={2} className={FIELD} />
        </div>
        {fileProblem ? <p role="alert" className="rounded-lg border border-orange-dark bg-white px-4 py-3 text-orange-dark">{t(`problem.${fileProblem}`)}</p> : null}
        {stats ? (
          <div className="space-y-3 rounded-lg bg-beige/60 p-4">
            <p className="font-semibold tabular-nums">{t("measured", { km: km(stats.distanceM), gain: stats.gainM, minutes: duration(t, estimateMinutes(stats.distanceM, stats.gainM)) })}</p>
            <TrailDrawing points={points} label={t("previewLabel")} />
            <div className="max-w-xs space-y-1.5">
              <label htmlFor="trail-minutes" className="text-sm font-semibold">{t("minutesLabel")}</label>
              <input id="trail-minutes" type="number" inputMode="numeric" min={5} max={600} value={minutesText} onChange={(event) => setMinutesText(event.target.value)} className={cn(FIELD, "tabular-nums")} />
              <p className="text-sm text-muted-foreground">{t("minutesHint")}</p>
            </div>
          </div>
        ) : null}
        <IdeaError error={error} />
        <button type="submit" disabled={pending || name.trim().length < 2 || points.length < 2} className={PRIMARY}>{t("add")}</button>
      </form>
    </div>
  )
}
