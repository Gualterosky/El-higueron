import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminVisitorsPanel } from "@/components/admin/admin-visitors-panel"
import { getAllVisitorEntries } from "@/lib/ingresos/queries"
import { getSiteSettings } from "@/lib/site-settings"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function AdminVisitorsPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const [entries, settings] = await Promise.all([getAllVisitorEntries(), getSiteSettings()])

  return (
    <AdminVisitorsPanel
      entries={entries}
      prices={{ climbing: settings.prices.climbing, camping: settings.prices.camping }}
      canDelete
    />
  )
}
