import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { FamilyPanel } from "@/components/admin/beta/family-panel"
import { requireRole } from "@/lib/auth/session"
import { getFamilyAnswers } from "@/lib/beta/content-queries"
import { readBeta } from "@/lib/beta/queries"

type Props = { params: Promise<{ locale: string }> }

/** Beta: Plan familiar. Only administrators (system_architecture.md, section 45.10). */
export default async function BetaFamilyPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const answers = await readBeta(getFamilyAnswers)

  return (
    <div className="space-y-8">
      <IdeaHeader page="family" />
      {answers ? <FamilyPanel answers={answers} /> : <NoIdeaData />}
    </div>
  )
}