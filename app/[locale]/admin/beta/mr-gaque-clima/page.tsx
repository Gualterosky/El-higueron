import { getTranslations, setRequestLocale } from "next-intl/server"
import { GaquePanel } from "@/components/admin/beta/gaque-panel"
import { NoForecast } from "@/components/admin/beta/no-forecast"
import { requireRole } from "@/lib/auth/session"
import { getOpenAiClient } from "@/lib/chat/openai"
import { DAILY_AI_CALLS, usedAiCalls } from "@/lib/clima/ai/limit"
import { getWeatherContext } from "@/lib/clima/context"
import { findOccasions, gaqueDays } from "@/lib/clima/gaque-view"
import { sourceInfo } from "@/lib/clima/source"
import { photoUrl } from "@/lib/media/photos"

// The model can take up to 30 seconds; the actions of this page use this same limit.
export const maxDuration = 60

type Props = {
  params: Promise<{ locale: string }>
}

/** Beta: the same data explained by Mr. Gaque. Opening the page makes no AI call. */
export default async function BetaGaquePage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])

  const [context, used] = await Promise.all([getWeatherContext(locale), usedAiCalls()])
  if (!context) {
    const t = await getTranslations("Panel.beta")
    return <NoForecast title="gaque" text={t("source.none")} />
  }
  const { days, today, t, f } = context
  return (
    <GaquePanel
      days={gaqueDays(days, t, context.locale)}
      occasions={findOccasions(days, today, t, f).map(({ photo, ...item }) => ({ ...item, photo: photoUrl(photo) }))}
      source={sourceInfo(context)}
      used={used}
      limit={DAILY_AI_CALLS}
      hasKey={getOpenAiClient() !== null}
    />
  )
}
