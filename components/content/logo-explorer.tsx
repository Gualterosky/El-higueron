"use client"

import { useId, useState, type KeyboardEvent, type ReactNode } from "react"
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react"
import { SEASON_LOGOS } from "@/lib/site-settings/season-logo"
import type { Season } from "@/lib/site-settings/types"
import { cn } from "@/lib/utils"

export type LogoPart = "leaf" | "paw" | "climber" | "mountain" | "tent"

/** A point of the logo, in % of the square icon (viewBox of public/logos/icono-*.svg). */
type Point = { x: number; y: number }

/**
 * Where each part is drawn. The climber is not in the same place in both logos.
 * `focus` = where the camera zooms; without it the whole leaf is shown.
 */
const PARTS: Record<LogoPart, { pin: Record<Season, Point>; focus?: Record<Season, Point>; zoom?: number }> = {
  leaf: { pin: { invierno: { x: 60, y: 24 }, verano: { x: 60, y: 24 } } },
  paw: { pin: { invierno: { x: 84, y: 30 }, verano: { x: 84, y: 30 } } },
  climber: {
    pin: { invierno: { x: 31, y: 61 }, verano: { x: 34, y: 59 } },
    focus: { invierno: { x: 31, y: 61 }, verano: { x: 34, y: 59 } },
    zoom: 2.3,
  },
  // The dark peak in the middle of the leaf, right of the climber (same place in both logos)
  mountain: {
    pin: { invierno: { x: 58, y: 58 }, verano: { x: 58, y: 58 } },
    focus: { invierno: { x: 57, y: 58 }, verano: { x: 57, y: 58 } },
    zoom: 1.8,
  },
  tent: {
    pin: { invierno: { x: 55, y: 78 }, verano: { x: 55, y: 78 } },
    focus: { invierno: { x: 55, y: 77 }, verano: { x: 55, y: 77 } },
    zoom: 2.1,
  },
}

/** Tips of the leaf: the "fingers" that give it the name "mano de oso". */
const LEAF_TIPS: Point[] = [
  { x: 19, y: 20 },
  { x: 49, y: 3 },
  { x: 86, y: 24 },
]

/** Same colours as SEASON_BACKGROUND: the spotlight fades to the card behind the logo. */
const CARD_COLOR: Record<Season, string> = { verano: "#fff0c9", invierno: "#dfeadb" }

export type LogoExplorerStep = {
  key: LogoPart
  label: string
  title: string
  body: ReactNode
  facts?: { label: string; value: ReactNode }[]
}

/**
 * Interactive explanation of the logo (system_architecture.md, 26.11): numbered points on the
 * leaf and a list of tabs; picking one zooms to that part and tells what it means.
 */
export function LogoExplorer({
  season,
  steps,
  texts,
}: {
  season: Season
  steps: LogoExplorerStep[]
  texts: { imageAlt: string; hint: string; previous: string; next: string; restart: string; counter: string; show: string }
}) {
  const [index, setIndex] = useState(0)
  const baseId = useId()
  const step = steps[index]
  const part = PARTS[step.key]
  const focus = part.focus?.[season]
  const zoom = focus ? (part.zoom ?? 2) : 1
  const isLast = index === steps.length - 1

  const tabId = (i: number) => `${baseId}-tab-${i}`
  const panelId = `${baseId}-panel`

  function select(next: number) {
    setIndex((next + steps.length) % steps.length)
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const moves: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowRight: index + 1,
      ArrowUp: index - 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: steps.length - 1,
    }
    if (!(event.key in moves)) return
    event.preventDefault()
    const next = (moves[event.key] + steps.length) % steps.length
    setIndex(next)
    document.getElementById(tabId(next))?.focus()
  }

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16">
      {/* The logo, big. The camera moves to the part that is selected. */}
      <div
        className="relative mx-auto aspect-square w-full max-w-[min(620px,72svh)] overflow-clip rounded-[2.5rem] shadow-2xl shadow-black/30"
        style={{ backgroundColor: CARD_COLOR[season] }}
      >
        <div
          className="absolute inset-[6%] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            transform: focus
              ? `scale(${zoom}) translate(${50 - focus.x}%, ${50 - focus.y}%)`
              : undefined,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- vector logo, no resizing needed */}
          <img
            src={SEASON_LOGOS[season].icon}
            alt={texts.imageAlt}
            className="size-full select-none"
            draggable={false}
          />

          {/* Spotlight: everything but the part fades into the card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none"
            style={{
              opacity: focus ? 1 : 0,
              background: focus
                ? `radial-gradient(14% 14% at ${focus.x}% ${focus.y}%, transparent 55%, ${CARD_COLOR[season]}d9 100%)`
                : undefined,
            }}
          />

          {/* The "fingers" of the bear's paw */}
          {step.key === "paw"
            ? LEAF_TIPS.map((tip, i) => (
                <span
                  key={`${tip.x}-${tip.y}`}
                  aria-hidden="true"
                  className="animate-pop-in absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-orange shadow-lg motion-safe:opacity-0"
                  style={{ left: `${tip.x}%`, top: `${tip.y}%`, animationDelay: `${i * 150}ms` }}
                />
              ))
            : null}

          {/* Numbered points: another way to pick a part */}
          {steps.map((item, i) => {
            const pin = PARTS[item.key].pin[season]
            const active = i === index
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => select(i)}
                aria-label={`${texts.show}: ${item.label}`}
                aria-pressed={active}
                tabIndex={-1}
                className={cn(
                  "absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-white text-sm font-bold shadow-lg transition-[scale,background-color,opacity] duration-500 motion-reduce:transition-none",
                  active ? "bg-forest text-white" : "bg-orange text-white hover:bg-orange-dark",
                  // Zoomed in, the numbers would cover the drawing: the tabs are enough.
                  focus && "pointer-events-none opacity-0",
                )}
                style={{ left: `${pin.x}%`, top: `${pin.y}%`, scale: `${1 / zoom}` }}
              >
                {!active ? <span aria-hidden="true" className="animate-pulse-ring absolute inset-0 rounded-full bg-orange" /> : null}
                <span className="relative">{i + 1}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* The parts, as tabs, and what each one means */}
      <div>
        <div role="tablist" aria-orientation="vertical" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
          {steps.map((item, i) => {
            const active = i === index
            return (
              <button
                key={item.key}
                id={tabId(i)}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={panelId}
                tabIndex={active ? 0 : -1}
                onClick={() => select(i)}
                onKeyDown={onTabKeyDown}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors",
                  active ? "bg-white text-forest" : "bg-white/10 text-white hover:bg-white/20",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full text-xs",
                    active ? "bg-forest text-white" : "bg-orange text-white",
                  )}
                >
                  {i + 1}
                </span>
                {item.label}
              </button>
            )
          })}
        </div>

        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={tabId(index)}
          aria-live="polite"
          className="mt-8 min-h-[16rem] lg:min-h-[25rem]"
        >
          <div key={step.key} className="animate-fade-in-up">
            <p className="text-sm font-semibold text-orange-light">
              {texts.counter.replace("{current}", String(index + 1)).replace("{total}", String(steps.length))}
            </p>
            <h3 className="font-title mt-1 text-4xl text-white md:text-5xl">{step.title}</h3>
            <div className="mt-4 max-w-xl text-pretty text-lg leading-relaxed text-white/90">{step.body}</div>
            {step.facts ? (
              <dl className="mt-6 grid max-w-xl gap-px overflow-clip rounded-xl bg-white/15">
                {step.facts.map((fact) => (
                  <div key={fact.label} className="bg-forest/95 px-4 py-3 sm:grid sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
                    <dt className="text-xs uppercase tracking-wider text-white/75 sm:pt-1">{fact.label}</dt>
                    <dd className="mt-1 text-white sm:mt-0">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => select(index - 1)}
            disabled={index === 0}
            className="inline-flex items-center gap-1 rounded-full border border-white/40 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            {texts.previous}
          </button>
          <button
            type="button"
            onClick={() => select(index + 1)}
            className="inline-flex items-center gap-1 rounded-full bg-orange px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-dark"
          >
            {isLast ? (
              <>
                <RotateCcw className="size-4" aria-hidden="true" />
                {texts.restart}
              </>
            ) : (
              <>
                {texts.next}
                <ChevronRight className="size-4" aria-hidden="true" />
              </>
            )}
          </button>
          <p className="w-full text-sm text-white/75 sm:w-auto">{texts.hint}</p>
        </div>
      </div>
    </div>
  )
}
