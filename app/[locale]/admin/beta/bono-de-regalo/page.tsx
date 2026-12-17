import { setRequestLocale } from "next-intl/server"
import { GiftPanel } from "@/components/admin/beta/gift-panel"
import { IdeaHeader, NoIdeaData } from "@/components/admin/beta/idea-parts"
import { requireRole } from "@/lib/auth/session"
import { getVouchers, readBeta } from "@/lib/beta/queries"
import { getSiteSettings } from "@/lib/site-settings"

type Props = {
  params: Promise<{ locale: string }>
}

/** Beta: Bono de regalo. Only for administrators (system_architecture.md, section 45). */
export default async function BetaGiftPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const [vouchers, settings] = await Promise.all([readBeta(getVouchers), getSiteSettings()])

  return (
    <div className="space-y-8">
      <IdeaHeader page="gift" />
      {vouchers ? <GiftPanel vouchers={vouchers} prices={settings.prices} /> : <NoIdeaData />}
    </div>
  )
}
