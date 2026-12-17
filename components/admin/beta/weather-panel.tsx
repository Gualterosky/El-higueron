"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import type { WeatherView } from "@/lib/clima/view"
import { BetaHeader, BetaTabs, SourceNote, type SourceInfo } from "./beta-parts"
import { WeatherCalendar } from "./weather-calendar"
import { WeatherPreviews } from "./weather-previews"
import { EventsSection, HeroSection, NightSection, PackSection, RockSection, WeekSection } from "./weather-sections"
import { WeatherTeam, type TeamData } from "./weather-team"

type Props = { view: WeatherView; team: TeamData; source: SourceInfo; heroPhoto: string }

/** Beta page 1: the first draft, with fixed rules and no AI. */
export function WeatherPanel({ view, team, source, heroPhoto }: Props) {
  const t = useTranslations("Panel.beta.weather")
  const [dayIndex, setDayIndex] = useState(view.firstDay)
  const day = view.days[dayIndex]
  const sky = (
    <div className="overflow-clip rounded-2xl border border-border/60 bg-background">
      <HeroSection headline={view.headline} photo={heroPhoto} />
      <WeekSection view={view} dayIndex={dayIndex} onDay={setDayIndex} />
      <NightSection day={day} />
      <PackSection day={day} />
      <RockSection day={day} />
      <EventsSection events={view.events} />
    </div>
  )

  return (
    <div className="space-y-8">
      <BetaHeader
        title={t.rich("title", { brand: (chunks) => <span className="font-brand">{chunks}</span> })}
        lead={t("lead")}
      >
        <SourceNote source={source} />
      </BetaHeader>
      <BetaTabs
        label={t("tabsLabel")}
        defaultTab="sky"
        tabs={[
          { key: "sky", name: t("tabs.sky"), content: sky },
          { key: "calendar", name: t("tabs.calendar"), content: <WeatherCalendar cells={view.calendar} offset={view.calendarOffset} /> },
          { key: "team", name: t("tabs.team"), content: <WeatherTeam team={team} /> },
          { key: "previews", name: t("tabs.previews"), content: <WeatherPreviews weekend={view.weekend} day={day} /> },
        ]}
      />
    </div>
  )
}
