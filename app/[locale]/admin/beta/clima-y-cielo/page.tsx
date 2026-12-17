import { getTranslations, setRequestLocale } from "next-intl/server"
import { NoForecast } from "@/components/admin/beta/no-forecast"
import { WeatherPanel } from "@/components/admin/beta/weather-panel"
import { requireRole } from "@/lib/auth/session"
import { getWeatherContext } from "@/lib/clima/context"
import { sourceInfo } from "@/lib/clima/source"
import { getTeam } from "@/lib/clima/team"
import { buildWeatherView } from "@/lib/clima/view"
import { photoUrl } from "@/lib/media/photos"

type Props = {
  params: Promise<{ locale: string }>
}

/** Beta: weather and sky without AI. Only for administrators (system_architecture.md, section 44). */
export default async function BetaWeatherPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])

  const context = await getWeatherContext(locale)
  if (!context) {
    const t = await getTranslations("Panel.beta")
    return <NoForecast title="weather" text={t("source.none")} />
  }
  const team = await getTeam(context)
  return (
    <WeatherPanel
      view={buildWeatherView(context.days, context.today, context.t, context.locale)}
      team={team}
      source={sourceInfo(context)}
      heroPhoto={photoUrl("mountainAfternoon")}
    />
  )
}
