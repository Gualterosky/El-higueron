"use client"

import { useMemo, useState } from "react"
import { Eye, EyeOff, Trash2, TriangleAlert } from "lucide-react"
import { useTranslations } from "next-intl"
import { TopoPhoto } from "@/components/muro/topo-photo"
import { addTipAction, deleteTipAction } from "@/lib/beta/actions"
import { MAX_TIP_LENGTH, pointAtProgress, visibleTips, type Tip, type TipKind } from "@/lib/beta/line-position"
import { GRADE_STYLES, routeLevel } from "@/lib/grades"
import { MURO_ROUTES } from "@/lib/muro/routes"
import { TOPO_PHOTO } from "@/lib/muro/topo"
import { cn } from "@/lib/utils"
import { Choice, FOCUS, PRIMARY, SECONDARY } from "./beta-parts"
import { FIELD, IdeaError, useIdeaAction } from "./idea-parts"

const zone = (position: number) => (position < 34 ? "low" : position < 67 ? "mid" : "high")

/** Beta sobre la línea: tips placed on a point of the drawn line of each route. */
export function TipsPanel({ tips }: { tips: Tip[] }) {
  const t = useTranslations("Panel.beta.ideas.tips")
  const [routeId, setRouteId] = useState<string>(MURO_ROUTES[0].id)
  const [onsight, setOnsight] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [kind, setKind] = useState<TipKind>("tip")
  const [position, setPosition] = useState(50)
  const [body, setBody] = useState("")
  const { run, pending, error } = useIdeaAction()

  const route = MURO_ROUTES.find(({ id }) => id === routeId) ?? MURO_ROUTES[0]
  const routeTips = useMemo(() => tips.filter((tip) => tip.routeId === routeId).sort((a, b) => a.position - b.position), [tips, routeId])
  const shown = visibleTips(routeTips, onsight)
  const hidden = routeTips.length - shown.length
  const draft = pointAtProgress(routeId, position)

  async function add(event: React.FormEvent) {
    event.preventDefault()
    const result = await run(() => addTipAction({ routeId, kind, position, body }))
    if (result?.ok) {
      setBody("")
      setSelected(result.id)
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="space-y-3 self-start lg:sticky lg:top-6">
        <TopoPhoto alt={t("photoAlt", { number: route.number })} active={[{ id: route.id, number: route.number }]} sizes="(min-width: 1024px) 24rem, 100vw">
          {shown.map((tip, index) => {
            const point = pointAtProgress(routeId, tip.position)
            if (!point) return null
            return (
              <button
                key={tip.id}
                type="button"
                onClick={() => setSelected(tip.id)}
                aria-label={t("markerLabel", { number: index + 1 })}
                style={{ left: `${(point[0] / TOPO_PHOTO.width) * 100}%`, top: `${(point[1] / TOPO_PHOTO.height) * 100}%` }}
                className={cn(
                  "absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-sm font-bold text-white shadow-md",
                  FOCUS,
                  tip.kind === "safety" ? "bg-[#b3261e]" : "bg-forest",
                  selected === tip.id && "ring-4 ring-orange",
                )}
              >
                {tip.kind === "safety" ? "!" : index + 1}
              </button>
            )
          })}
          {draft && !onsight ? (
            <span
              aria-hidden="true"
              style={{ left: `${(draft[0] / TOPO_PHOTO.width) * 100}%`, top: `${(draft[1] / TOPO_PHOTO.height) * 100}%` }}
              className="pointer-events-none absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-white bg-orange/40"
            />
          ) : null}
        </TopoPhoto>
        <p className="text-sm text-muted-foreground">{t("legend")}</p>
      </div>

      <div className="space-y-8">
        <section aria-labelledby="tips-route" className="space-y-3">
          <h3 id="tips-route" className="font-title text-2xl">{t("routeTitle")}</h3>
          <div className="flex flex-wrap gap-2">
            {MURO_ROUTES.map(({ id, number, level }) => (
              <Choice key={id} active={id === routeId} onClick={() => { setRouteId(id); setSelected(null) }}>
                <span className="tabular-nums">{number}</span> · {level}
              </Choice>
            ))}
          </div>
          <p className="flex flex-wrap items-center gap-2 text-base">
            <span className={cn("rounded-lg border px-2 py-1 text-sm font-semibold", GRADE_STYLES[routeLevel(route.level)].chip)}>{route.level}</span>
            <span className="text-muted-foreground">{route.height} · {t("anchors", { count: route.anchors })}</span>
          </p>
        </section>

        <section aria-labelledby="tips-list" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="tips-list" className="font-title text-2xl">{t("listTitle")}</h3>
            <button type="button" aria-pressed={onsight} onClick={() => setOnsight((value) => !value)} className={SECONDARY}>
              {onsight ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
              {onsight ? t("onsightOn") : t("onsightOff")}
            </button>
          </div>
          {onsight ? <p className="rounded-lg bg-beige/60 px-4 py-3 text-sm">{t("onsightNote", { count: hidden })}</p> : null}
          {shown.length === 0 ? (
            <p className="rounded-xl border border-dashed border-forest/30 px-4 py-6 text-center text-muted-foreground">{t("empty")}</p>
          ) : (
            <ol className="space-y-3">
              {shown.map((tip, index) => (
                <li
                  key={tip.id}
                  className={cn("flex gap-3 rounded-xl border bg-white px-4 py-3", selected === tip.id ? "border-orange ring-2 ring-orange/40" : "border-forest/20")}
                >
                  <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white", tip.kind === "safety" ? "bg-[#b3261e]" : "bg-forest")}>
                    {tip.kind === "safety" ? "!" : index + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                      {tip.kind === "safety" ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#b3261e]">
                          <TriangleAlert aria-hidden="true" className="size-4" />
                          {t("kinds.safety")}
                        </span>
                      ) : null}
                      <span>{t(`zones.${zone(tip.position)}`)}</span>
                      <span>· {tip.mine ? t("you") : tip.author}</span>
                    </p>
                    <p className="whitespace-pre-line break-words text-base leading-relaxed">{tip.body}</p>
                  </div>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => void run(() => deleteTipAction(tip.id))}
                    aria-label={t("delete")}
                    className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-beige/60 hover:text-orange-dark disabled:opacity-60", FOCUS)}
                  >
                    <Trash2 aria-hidden="true" className="size-5" />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <form onSubmit={add} className="space-y-4 rounded-xl border border-forest/20 bg-white p-4 sm:p-5">
          <h3 className="font-title text-2xl">{t("formTitle", { number: route.number })}</h3>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">{t("kindLabel")}</legend>
            <div className="flex flex-wrap gap-2">
              <Choice active={kind === "tip"} onClick={() => setKind("tip")}>{t("kinds.tip")}</Choice>
              <Choice active={kind === "safety"} onClick={() => setKind("safety")}>{t("kinds.safety")}</Choice>
            </div>
          </fieldset>
          <div className="space-y-2">
            <label htmlFor="tip-position" className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
              <span>{t("positionLabel")}</span>
              <span className="font-normal text-muted-foreground">{t(`zones.${zone(position)}`)}</span>
            </label>
            <input
              id="tip-position"
              type="range"
              min={0}
              max={100}
              step={1}
              value={position}
              onChange={(event) => setPosition(Number(event.target.value))}
              className={cn("w-full accent-[#2d5a3d]", FOCUS)}
            />
            <p className="flex justify-between text-xs text-muted-foreground"><span>{t("foot")}</span><span>{t("anchor")}</span></p>
          </div>
          <div className="space-y-2">
            <label htmlFor="tip-body" className="text-sm font-semibold">{t("bodyLabel")}</label>
            <textarea
              id="tip-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={MAX_TIP_LENGTH}
              rows={3}
              placeholder={t("bodyPlaceholder")}
              className={cn(FIELD, "resize-y")}
            />
            <p className="text-right text-xs text-muted-foreground tabular-nums">{body.length}/{MAX_TIP_LENGTH}</p>
          </div>
          <IdeaError error={error} />
          <button type="submit" disabled={pending || body.trim().length < 3} className={PRIMARY}>{t("submit")}</button>
        </form>
      </div>
    </div>
  )
}
