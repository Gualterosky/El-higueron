import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { LibretaPanel } from "@/components/admin/beta/libreta-panel"
import { requireRole } from "@/lib/auth/session"
import { getClimbLog, readBeta } from "@/lib/beta/queries"

type Props = {
  params: Promise<{ locale: string }>
}

/** Beta: Libreta de escalada. Only for administrators (system_architecture.md, section 45). */
export default async function BetaLogbookPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["administrador"])
  const entries = await readBeta(() => getClimbLog(session.user.id))

  return (
    <div className="space-y-8">
      <IdeaHeader page="libreta" />
      {entries ? <LibretaPanel entries={entries} /> : <NoIdeaData />}
    </div>
  )
}
