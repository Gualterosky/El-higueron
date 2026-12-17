import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { ParkingPanel } from "@/components/admin/beta/parking-panel"
import { requireRole } from "@/lib/auth/session"
import { readBeta } from "@/lib/beta/queries"
import { getParking } from "@/lib/beta/ops-queries"
import { bogotaToday } from "@/lib/date"

type Props = { params: Promise<{ locale: string }> }

/** Beta: Cupos de carro, logistics for the team. Only administrators (system_architecture.md, section 45.10). */
export default async function BetaParkingPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const data = await readBeta(() => getParking(bogotaToday()))

  return (
    <div className="space-y-8">
      <IdeaHeader page="parking" />
      {data ? <ParkingPanel capacity={data.capacity} days={data.days} vehicles={data.vehicles} /> : <NoIdeaData />}
    </div>
  )
}