import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { TrailsPanel } from "@/components/admin/beta/trails-panel"
import { requireRole } from "@/lib/auth/session"
import { getTrails } from "@/lib/beta/content-queries"
import { readBeta } from "@/lib/beta/queries"

type Props = { params: Promise<{ locale: string }> }

/** Beta: Caminatas cortas con mapa. Only administrators (system_architecture.md, section 45.10). */
export default async function BetaTrailsPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const trails = await readBeta(getTrails)

  return (
    <div className="space-y-8">
      <IdeaHeader page="trails" />
      {trails ? <TrailsPanel trails={trails} /> : <NoIdeaData />}
    </div>
  )
}