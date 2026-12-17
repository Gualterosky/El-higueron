import { getTranslations, setRequestLocale } from "next-intl/server"
import { NoForecast } from "@/components/admin/beta/no-forecast"
import { WeatherPanel } from "@/components/admin/beta/weather-panel"
import { requireRole } from "@/lib/auth/session"
import { getWeatherContext, type WeatherContext } from "@/lib/clima/context"
import { addDays } from "@/lib/clima/days"
import { sourceInfo } from "@/lib/clima/source"
import { listNights } from "@/lib/clima/store"
import { buildWeatherView, checkNights, teamNights } from "@/lib/clima/view"
import { photoUrl } from "@/lib/media/photos"
import { getUpcomingOccupancy } from "@/lib/reservas/occupancy"

type Props = {
  params: Promise<{ locale: string }>
}

const CHECKED_NIGHTS = 10

async function getTeam({ state, today, days, t, f }: WeatherContext) {
  const [bookings, records] = await Promise.all([
    getUpcomingOccupancy(days.length + 1),
    state.persisted ? listNights(today, CHECKED_NIGHTS) : [],
  ])
  const yesterday = addDays(today, -1)
  return {
    nights: teamNights(days, bookings, t, f),
    checks: checkNights(records, f),
    yesterday: {
      date: yesterday,
      label: f.day(yesterday).short,
      observed: records.find(({ date }) => date === yesterday)?.observed ?? [],
    },
  }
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
