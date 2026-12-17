import { setRequestLocale } from "next-intl/server"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { GroupPanel } from "@/components/admin/beta/group-panel"
import { requireRole } from "@/lib/auth/session"
import { getSiteSettings } from "@/lib/site-settings"

type Props = { params: Promise<{ locale: string }> }

/** Beta: Cotizador para grupos. It needs no table: it reads the prices of the panel (section 45.10). */
export default async function BetaGroupPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const { prices } = await getSiteSettings()

  return (
    <div className="space-y-8">
      <IdeaHeader page="group" />
      <GroupPanel prices={{ climbing: prices.climbing, camping: prices.camping }} />
    </div>
  )
}