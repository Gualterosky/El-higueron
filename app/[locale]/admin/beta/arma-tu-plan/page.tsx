import { setRequestLocale } from "next-intl/server"
import { IdeaHeader } from "@/components/admin/beta/idea-parts"
import { PlanPanel } from "@/components/admin/beta/plan-panel"
import { requireRole } from "@/lib/auth/session"
import { getCampingTentInfo } from "@/lib/equipos/item-queries"
import { getSiteSettings } from "@/lib/site-settings"

type Props = {
  params: Promise<{ locale: string }>
}

/** Beta: Arma tu plan. Only for administrators; it needs no new table (system_architecture.md, section 45). */
export default async function BetaPlanPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const [settings, tent] = await Promise.all([getSiteSettings(), getCampingTentInfo()])

  return (
    <div className="space-y-8">
      <IdeaHeader page="plan" />
      <PlanPanel prices={{ ...settings.prices, tentPerNight: tent?.pricePerNight ?? null }} tentsAvailable={tent?.maxTents ?? 0} />
    </div>
  )
}
