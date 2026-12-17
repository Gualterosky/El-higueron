"use client"

import { useId } from "react"
import { Cloud, CloudRain, CloudSun, Sun } from "lucide-react"
import { useTranslations } from "next-intl"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import type { Rating } from "@/lib/clima/types"
import type { Fact, MoonView, WeatherIconName } from "@/lib/clima/view"

/** Pieces shared by the Beta pages (system_architecture.md, section 44). */

export const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
export const PRIMARY = cn("inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-orange px-5 text-base font-semibold text-white motion-safe:transition-colors hover:bg-orange-dark disabled:cursor-not-allowed disabled:opacity-60", FOCUS)
export const SECONDARY = cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-forest/35 bg-white px-4 text-sm font-semibold text-forest motion-safe:transition-colors hover:bg-beige/50 disabled:cursor-not-allowed disabled:opacity-60", FOCUS)

const choice = (active: boolean) =>
  cn(
    "min-h-11 rounded-lg border px-4 py-2 text-left text-[15px] font-semibold motion-safe:transition-colors",
    FOCUS,
    active ? "border-forest bg-forest text-white" : "border-forest/30 bg-white text-forest hover:bg-beige/50",
  )

/** One of several options; the chosen one stays marked. */
export function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={choice(active)}>
      {children}
    </button>
  )
}

export function MoonDrawing({ moon, label, className, dark = "#1f3a2a", lit = "#f6ecd2" }: { moon: MoonView; label?: string; className?: string; dark?: string; lit?: string }) {
  // Lit part: half a circle plus the edge of the shadow, an ellipse that narrows with the phase.
  const cos = Math.cos((moon.angle * Math.PI) / 180)
  const edge = (Math.abs(cos) * 100).toFixed(1)
  const waxing = moon.angle < 180
  const path = `M0 -100 A100 100 0 0 ${waxing ? 1 : 0} 0 100 A${edge} 100 0 0 ${cos < 0 === waxing ? 1 : 0} 0 -100 Z`
  return (
    <svg viewBox="-106 -106 212 212" className={className} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      <circle r="100" fill={dark} />
      <path d={path} fill={lit} />
    </svg>
  )
}

const ICONS = { sun: Sun, partly: CloudSun, cloud: Cloud, rain: CloudRain }

export function WeatherIcon({ name, className }: { name: WeatherIconName; className?: string }) {
  const Icon = ICONS[name]
  return <Icon aria-hidden="true" strokeWidth={1.5} className={className} />
}

const RATING: Record<Rating, string> = {
  ideal: "border-forest bg-forest text-white",
  ok: "border-[#e5a765] bg-[#ffd9a8] text-[#4a2300]",
  poor: "border-dashed border-[#8a7a68] bg-white text-[#5c4a3a]",
}

export function RatingTag({ rating, className, children }: { rating: Rating; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center justify-center rounded-lg border px-3 py-1 text-center text-sm font-semibold leading-tight", RATING[rating], className)}>
      {children}
    </span>
  )
}

export function FactList({ facts, dark = false, className }: { facts: Fact[]; dark?: boolean; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-5 gap-y-4", className)}>
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt className={cn("text-sm", dark ? "text-[#cdd8c8]" : "text-muted-foreground")}>{label}</dt>
          <dd className="text-2xl font-semibold leading-tight tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export type SourceInfo = { checkedAt: string; status: "fresh" | "refreshing" | "old"; persisted: boolean }

/** Where the data comes from and how old it is. The credit to MET Norway is part of its license. */
export function SourceNote({ source }: { source: SourceInfo }) {
  const t = useTranslations("Panel.beta.source")
  return (
    <div className="space-y-3 text-sm text-muted-foreground">
      <p>
        <span className="block">{t("checked", { date: source.checkedAt })}</span>
        {source.status !== "fresh" && <>{t(source.status)} </>}
        <a href="https://api.met.no/doc/License" target="_blank" rel="noopener noreferrer" className={cn("rounded underline underline-offset-2 hover:text-forest", FOCUS)}>
          {t("credit")}
        </a>
        .
      </p>
      {!source.persisted && <p className="rounded-lg bg-[#ffd9a8] px-4 py-3 text-[#3d1d00]">{t("memory")}</p>}
    </div>
  )
}

export function BetaHeader({ title, lead, children }: { title: React.ReactNode; lead: string; children?: React.ReactNode }) {
  const t = useTranslations("Panel.beta")
  return (
    <header className="space-y-3">
      <p className="inline-flex rounded-lg bg-beige px-3 py-1 text-sm font-semibold text-forest">{t("badge")}</p>
      <h2 className="font-title text-3xl leading-tight text-forest sm:text-4xl">{title}</h2>
      <p className="max-w-3xl text-base leading-relaxed text-muted-foreground">{lead}</p>
      {children}
    </header>
  )
}

/**
 * Tabs that wrap on a phone instead of hiding behind a scroll. With `keep`, changing the tab does
 * not erase what was written or answered in the others.
 */
export function BetaTabs({ label, tabs, defaultTab, keep = false, onChange }: {
  label: string
  defaultTab: string
  tabs: { key: string; name: string; content: React.ReactNode }[]
  keep?: boolean
  onChange?: () => void
}) {
  return (
    <Tabs defaultValue={defaultTab} onValueChange={onChange} className="gap-8">
      <TabsList aria-label={label} className="flex h-auto w-full flex-wrap justify-start gap-2 bg-transparent p-0">
        {tabs.map(({ key, name }) => (
          <TabsTrigger
            key={key}
            value={key}
            className="h-auto min-h-11 flex-none rounded-lg border-forest/30 bg-white px-4 text-[15px] font-semibold text-forest hover:bg-beige/50 data-[state=active]:border-forest data-[state=active]:bg-forest data-[state=active]:text-white data-[state=active]:shadow-none"
          >
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map(({ key, content }) => (
        <TabsContent key={key} value={key} {...(keep && { forceMount: true, className: "data-[state=inactive]:hidden" })}>{content}</TabsContent>
      ))}
    </Tabs>
  )
}

/** Title and explanation of one tool, with the tool below. */
export function Tool({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="space-y-6">
      <div className="space-y-2">
        <h3 id={id} className="font-title text-3xl leading-tight">{title}</h3>
        <p className="max-w-2xl leading-relaxed text-muted-foreground">{text}</p>
      </div>
      {children}
    </section>
  )
}
