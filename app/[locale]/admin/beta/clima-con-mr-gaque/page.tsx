import { getTranslations, setRequestLocale } from "next-intl/server"
import { FullPanel } from "@/components/admin/beta/full-panel"
import { NoForecast } from "@/components/admin/beta/no-forecast"
import { requireRole } from "@/lib/auth/session"
import { getOpenAiClient } from "@/lib/chat/openai"
import { DAILY_AI_CALLS, usedAiCalls } from "@/lib/clima/ai/limit"
import { getWeatherContext } from "@/lib/clima/context"
import { findOccasions, gaqueDays } from "@/lib/clima/gaque-view"
import { sourceInfo } from "@/lib/clima/source"
import { getTeam } from "@/lib/clima/team"
import { buildWeatherView } from "@/lib/clima/view"
import { photoUrl } from "@/lib/media/photos"

// The model can take up to 30 seconds; the actions of this page use this same limit.
export const maxDuration = 60

type Props = {
  params: Promise<{ locale: string }>
}

/** Beta: the two other pages in one. Opening it makes no AI call (system_architecture.md, section 44). */
export default async function BetaFullPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])

  const [context, used] = await Promise.all([getWeatherContext(locale), usedAiCalls()])
  if (!context) {
    const t = await getTranslations("Panel.beta")
    return <NoForecast title="full" text={t("source.none")} />
  }
  const { days, today, t, f } = context
  return (
    <FullPanel
      view={buildWeatherView(days, today, t, context.locale)}
      team={await getTeam(context)}
      gaqueDays={gaqueDays(days, t, context.locale)}
      occasions={findOccasions(days, today, t, f).map(({ photo, ...item }) => ({ ...item, photo: photoUrl(photo) }))}
      source={sourceInfo(context)}
      heroPhoto={photoUrl("mountainAfternoon")}
      used={used}
      limit={DAILY_AI_CALLS}
      hasKey={getOpenAiClient() !== null}
    />
  )
}
