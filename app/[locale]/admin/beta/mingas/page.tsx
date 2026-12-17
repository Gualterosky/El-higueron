import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { MingaPanel } from "@/components/admin/beta/minga-panel"
import { requireRole } from "@/lib/auth/session"
import { getMingas } from "@/lib/beta/content-queries"
import { readBeta } from "@/lib/beta/queries"
import { addDaysIso } from "@/lib/beta/logistics"
import { bogotaToday } from "@/lib/date"

type Props = { params: Promise<{ locale: string }> }

/** Beta: Mingas del lugar. Only administrators (system_architecture.md, section 45.10). */
export default async function BetaMingaPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["administrador"])
  const today = bogotaToday()
  const data = await readBeta(() => getMingas(session.user.id, addDaysIso(today, -30)))

  return (
    <div className="space-y-8">
      <IdeaHeader page="minga" />
      {data ? <MingaPanel mingas={data.mingas} board={data.board} today={today} /> : <NoIdeaData />}
    </div>
  )
}