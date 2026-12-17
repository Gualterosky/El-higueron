import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { CalendarPanel } from "@/components/admin/beta/calendar-panel"
import { requireRole } from "@/lib/auth/session"
import { readBeta } from "@/lib/beta/queries"
import { getCalendar } from "@/lib/beta/ops-queries"
import { bogotaToday } from "@/lib/date"

type Props = { params: Promise<{ locale: string }> }

/** Beta: Calendario de cupos, for the team. Only administrators (system_architecture.md, section 45.10). */
export default async function BetaCalendarPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const data = await readBeta(() => getCalendar(bogotaToday()))

  return (
    <div className="space-y-8">
      <IdeaHeader page="calendar" />
      {data ? <CalendarPanel {...data} /> : <NoIdeaData />}
    </div>
  )
}