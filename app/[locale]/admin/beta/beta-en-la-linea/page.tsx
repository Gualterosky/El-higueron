import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { TipsPanel } from "@/components/admin/beta/tips-panel"
import { requireRole } from "@/lib/auth/session"
import { getTips, readBeta } from "@/lib/beta/queries"

type Props = {
  params: Promise<{ locale: string }>
}

/** Beta: Beta sobre la línea. Only for administrators (system_architecture.md, section 45). */
export default async function BetaTipsPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["administrador"])
  const tips = await readBeta(() => getTips(session.user.id))

  return (
    <div className="space-y-8">
      <IdeaHeader page="tips" />
      {tips ? <TipsPanel tips={tips} /> : <NoIdeaData />}
    </div>
  )
}
