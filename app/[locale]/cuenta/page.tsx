import { setRequestLocale } from "next-intl/server"
import { wasReopenedRecently } from "@/lib/auth/close-account"
import { requireRole } from "@/lib/auth/session"
import { db } from "@/lib/db"
import { getPhoneNotice } from "@/lib/auth/phone-notice"
import { getMyActivityCounts } from "@/lib/cuenta/queries"
import { CuentaHomePanel } from "@/components/cuenta/cuenta-home-panel"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function CuentaPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["visitante"])

  const [recovered, counts, phoneNotice] = await Promise.all([
    wasReopenedRecently({ db }, session.user.id).catch((error: unknown) => {
      // Only a notice: the page works without it.
      console.error("[auth] wasReopenedRecently failed:", error)
      return false
    }),
    getMyActivityCounts(session.user.id).catch((error: unknown) => {
      // The counters are not essential: without them the page shows a dash.
      console.error("[cuenta] getMyActivityCounts failed:", error)
      return null
    }),
    getPhoneNotice(session.user.id).catch((error: unknown) => {
      // Only a notice: the page works without it.
      console.error("[cuenta] getPhoneNotice failed:", error)
      return null
    }),
  ])

  return (
    <CuentaHomePanel
      userName={session.user.name}
      recovered={recovered}
      counts={counts}
      phoneNotice={phoneNotice}
    />
  )
}
