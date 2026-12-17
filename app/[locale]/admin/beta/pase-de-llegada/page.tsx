import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { PassPanel } from "@/components/admin/beta/pass-panel"
import { requireRole } from "@/lib/auth/session"
import { getMyPasses, getPassByCode, getTodayPasses, readBeta } from "@/lib/beta/queries"
import { normalizePassCode } from "@/lib/beta/pass"
import { bogotaToday } from "@/lib/date"
import { getSiteSettings } from "@/lib/site-settings"
import { formatTime } from "@/lib/site-settings/types"

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ codigo?: string | string[] }>
}

/** Beta: Pase de llegada. Only for administrators (system_architecture.md, section 45). */
export default async function BetaArrivalPassPage({ params, searchParams }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["administrador"])
  const { codigo } = await searchParams
  const initialCode = typeof codigo === "string" ? normalizePassCode(codigo) : null

  const todayDate = bogotaToday()
  const [data, settings] = await Promise.all([
    readBeta(async () => ({
      passes: await getMyPasses(session.user.id),
      today: await getTodayPasses(todayDate),
      scanned: initialCode ? await getPassByCode(initialCode) : null,
    })),
    getSiteSettings(),
  ])
  const range = ({ open, close }: { open: string; close: string }) => `${formatTime(open, locale)} – ${formatTime(close, locale)}`

  return (
    <div className="space-y-8">
      <IdeaHeader page="pass" />
      {data ? (
        <PassPanel
          passes={data.passes}
          today={data.today}
          prices={settings.prices}
          todayDate={todayDate}
          hours={{ weekdays: range(settings.openingHours.weekdays), weekends: range(settings.openingHours.weekends) }}
          initialPass={data.scanned}
        />
      ) : (
        <NoIdeaData />
      )}
    </div>
  )
}
