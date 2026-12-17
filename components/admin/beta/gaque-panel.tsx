"use client"

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import type { GaqueDay, OccasionId } from "@/lib/clima/gaque-view"
import { BetaHeader, BetaTabs, SourceNote, type SourceInfo } from "./beta-parts"
import { GaqueNight, GaquePhoto } from "./gaque-night"
import { GaqueContext } from "./gaque-parts"
import { GaqueBriefing, GaquePosts, GaqueQuestions } from "./gaque-team"
import { GaqueBooking, GaqueExplain, GaquePlan } from "./gaque-visitor"

export type OccasionCard = { id: OccasionId; name: string; why: string; photo: string }

type Props = {
  days: GaqueDay[]
  occasions: OccasionCard[]
  source: SourceInfo
  used: number | null
  limit: number
  hasKey: boolean
}

/** Beta page 2: the second draft. Nothing is asked to the AI until somebody presses a button. */
export function GaquePanel({ days, occasions, source, used: initialUsed, limit, hasKey }: Props) {
  const t = useTranslations("Panel.beta.gaque")
  const tWeather = useTranslations("Panel.beta.weather")
  const [used, setUsed] = useState(initialUsed)
  const context = useMemo(() => ({ hasKey, onUsed: setUsed }), [hasKey])

  return (
    <GaqueContext.Provider value={context}>
      <div className="space-y-8">
        <BetaHeader title={t("title")} lead={t("lead")}>
          <p className="font-semibold text-forest tabular-nums">
            {used === null ? t("counterUnknown", { limit }) : t("counter", { used, limit })}
          </p>
          {!hasKey && <p className="rounded-lg bg-[#ffd9a8] px-4 py-3 text-[#3d1d00]">{t("noKey")}</p>}
          <SourceNote source={source} />
        </BetaHeader>
        <BetaTabs
          label={tWeather("tabsLabel")}
          defaultTab="plan"
          tabs={[
            { key: "plan", name: t("tabs.plan"), content: <GaquePlan /> },
            { key: "explain", name: t("tabs.explain"), content: <GaqueExplain days={days} /> },
            { key: "booking", name: t("tabs.booking"), content: <GaqueBooking /> },
            { key: "night", name: t("tabs.night"), content: <GaqueNight days={days} /> },
            { key: "photo", name: t("tabs.photo"), content: <GaquePhoto /> },
            { key: "team", name: t("tabs.team"), content: <GaqueBriefing /> },
            { key: "posts", name: t("tabs.posts"), content: <GaquePosts occasions={occasions} /> },
            { key: "questions", name: t("tabs.questions"), content: <GaqueQuestions /> },
          ]}
        />
      </div>
    </GaqueContext.Provider>
  )
}
