import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { WhoGoesPanel } from "@/components/admin/beta/who-goes-panel"
import { requireRole } from "@/lib/auth/session"
import { getWhoGoes, readBeta } from "@/lib/beta/queries"
import { bogotaToday } from "@/lib/date"

type Props = {
  params: Promise<{ locale: string }>
}

/** Beta: ¿Quién va?. Only for administrators (system_architecture.md, section 45). */
export default async function BetaWhoGoesPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["administrador"])
  const today = bogotaToday()
  const data = await readBeta(() => getWhoGoes(session.user.id, today))

  return (
    <div className="space-y-8">
      <IdeaHeader page="who" />
      {data ? <WhoGoesPanel plans={data.plans} joins={data.joins} today={today} /> : <NoIdeaData />}
    </div>
  )
}
