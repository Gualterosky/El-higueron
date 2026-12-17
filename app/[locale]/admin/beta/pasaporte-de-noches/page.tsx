import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { PassportPanel } from "@/components/admin/beta/passport-panel"
import { requireRole } from "@/lib/auth/session"
import { getPassportBoard } from "@/lib/beta/ops-queries"
import { readBeta } from "@/lib/beta/queries"
import { bogotaToday } from "@/lib/date"

type Props = { params: Promise<{ locale: string }> }

/** Beta: Pasaporte de noches. It reads reservations only, no table of its own (section 45.10). */
export default async function BetaPassportPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["administrador"])
  const board = await readBeta(() => getPassportBoard(bogotaToday()))

  return (
    <div className="space-y-8">
      <IdeaHeader page="passport" />
      {board ? <PassportPanel mine={board.find((row) => row.userId === session.user.id) ?? null} board={board} /> : <NoIdeaData />}
    </div>
  )
}