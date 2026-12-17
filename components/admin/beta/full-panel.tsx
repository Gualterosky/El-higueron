"use client"

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { cn } from "@/lib/utils"
import type { GaqueDay } from "@/lib/clima/gaque-view"
import type { WeatherView } from "@/lib/clima/view"
import { BetaHeader, BetaTabs, FOCUS, PRIMARY, SECONDARY, SourceNote, type SourceInfo } from "./beta-parts"
import { GaqueNight, GaquePhoto, stopVoice } from "./gaque-night"
import type { OccasionCard } from "./gaque-panel"
import { GaqueContext, GaqueCounter } from "./gaque-parts"
import { GaqueBriefing, GaquePosts, GaqueQuestions } from "./gaque-team"
import { GaqueBooking, GaqueExplain, GaquePlan } from "./gaque-visitor"
import { WeatherCalendar } from "./weather-calendar"
import { WeatherPreviews } from "./weather-previews"
import { EventsSection, HeroSection, NightSection, PackSection, RockSection, WeekSection } from "./weather-sections"
import { WeatherTeam, type TeamData } from "./weather-team"

type Props = {
  view: WeatherView
  team: TeamData
  /** Same days and order as `view.days`. */
  gaqueDays: GaqueDay[]
  occasions: OccasionCard[]
  source: SourceInfo
  heroPhoto: string
  used: number | null
  limit: number
  hasKey: boolean
}

/** Order of the long tab. Each one is also a link of the index. */
const PARTS = ["week", "explain", "plan", "night", "guide", "pack", "rock", "events", "photo"] as const
type Part = (typeof PARTS)[number]

const anchor = (part: Part) => `beta-${part}`

function Anchor({ part, className, children }: { part: Part; className?: string; children: React.ReactNode }) {
  return <div id={anchor(part)} className={cn("scroll-mt-24", className)}>{children}</div>
}

/**
 * Beta page 3: the weather and the sky together with Mr. Gaque. One chosen day moves everything:
 * ratings, explanation, moon, night guide, packing list and rock.
 */
export function FullPanel({ view, team, gaqueDays, occasions, source, heroPhoto, used: initialUsed, limit, hasKey }: Props) {
  const t = useTranslations("Panel.beta.full")
  const [dayIndex, setDayIndex] = useState(view.firstDay)
  const [used, setUsed] = useState(initialUsed)
  const context = useMemo(() => ({ hasKey, onUsed: setUsed }), [hasKey])
  const day = view.days[dayIndex]

  function changeDay(index: number) {
    stopVoice()
    setDayIndex(index)
  }

  const visit = (
    <div className="overflow-clip rounded-2xl border border-border/60 bg-background">
      <HeroSection headline={view.headline} photo={heroPhoto}>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={`#${anchor("plan")}`} className={PRIMARY}>{t("makePlan")}</a>
          <a href={`#${anchor("week")}`} className={cn(SECONDARY, "min-h-12")}>{t("seeWeek")}</a>
        </div>
      </HeroSection>

      <nav aria-label={t("index")} className="border-b border-border px-5 py-5 sm:px-8">
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {PARTS.map((part) => (
            <li key={part}>
              <a href={`#${anchor(part)}`} className={cn("inline-flex min-h-11 items-center rounded text-[15px] font-semibold text-forest underline decoration-forest/35 underline-offset-4 hover:decoration-forest", FOCUS)}>
                {t(`parts.${part}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <Anchor part="week">
        <WeekSection view={view} dayIndex={dayIndex} onDay={changeDay}>
          <Anchor part="explain" className="mt-12 border-t border-border pt-10">
            <GaqueExplain days={gaqueDays} date={day.date} />
          </Anchor>
        </WeekSection>
      </Anchor>

      <Anchor part="plan" className="border-t border-border bg-beige/40 px-5 py-12 sm:px-8">
        <GaquePlan day={day.short} />
      </Anchor>

      <Anchor part="night">
        <NightSection day={day} />
      </Anchor>
      <Anchor part="guide" className="px-5 py-12 sm:px-8">
        <GaqueNight days={gaqueDays} date={day.date} />
      </Anchor>

      <Anchor part="pack"><PackSection day={day} /></Anchor>
      <Anchor part="rock"><RockSection day={day} /></Anchor>
      <Anchor part="events"><EventsSection events={view.events} /></Anchor>
      <Anchor part="photo" className="border-t border-border px-5 py-12 sm:px-8">
        <GaquePhoto />
      </Anchor>
    </div>
  )

  return (
    <GaqueContext.Provider value={context}>
      <div className="space-y-8">
        <BetaHeader title={t("title")} lead={t("lead")}>
          <GaqueCounter used={used} limit={limit} hasKey={hasKey} />
          <SourceNote source={source} />
        </BetaHeader>
        <BetaTabs
          keep
          onChange={stopVoice}
          label={t("tabsLabel")}
          defaultTab="visit"
          tabs={[
            { key: "visit", name: t("tabs.visit"), content: visit },
            {
              key: "book",
              name: t("tabs.book"),
              content: (
                <div className="space-y-14">
                  <WeatherCalendar cells={view.calendar} offset={view.calendarOffset} />
                  <GaqueBooking />
                </div>
              ),
            },
            {
              key: "team",
              name: t("tabs.team"),
              content: (
                <div className="space-y-14">
                  <GaqueBriefing />
                  <WeatherTeam team={team} />
                  <GaquePosts occasions={occasions} />
                  <GaqueQuestions />
                </div>
              ),
            },
            { key: "previews", name: t("tabs.previews"), content: <WeatherPreviews weekend={view.weekend} day={day} /> },
          ]}
        />
      </div>
    </GaqueContext.Provider>
  )
}
