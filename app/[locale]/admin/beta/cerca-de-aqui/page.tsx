import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { NearbyPanel } from "@/components/admin/beta/nearby-panel"
import { requireRole } from "@/lib/auth/session"
import { getPlaces } from "@/lib/beta/content-queries"
import { readBeta } from "@/lib/beta/queries"

type Props = { params: Promise<{ locale: string }> }

/** Beta: Cerca de aquí. Only administrators (system_architecture.md, section 45.10). */
export default async function BetaNearbyPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const places = await readBeta(getPlaces)

  return (
    <div className="space-y-8">
      <IdeaHeader page="nearby" />
      {places ? <NearbyPanel places={places} /> : <NoIdeaData />}
    </div>
  )
}