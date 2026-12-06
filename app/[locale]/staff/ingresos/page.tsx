import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminVisitorsPanel } from "@/components/admin/admin-visitors-panel"
import { getAllVisitorEntries } from "@/lib/ingresos/queries"
import { getSiteSettings } from "@/lib/site-settings"

type Props = {
  params: Promise<{ locale: string }>
}

/** Staff registers and edits entries; only the admin deletes them. */
export default async function StaffVisitorsPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["staff", "administrador"])
  const [entries, settings] = await Promise.all([getAllVisitorEntries(), getSiteSettings()])

  return (
    <AdminVisitorsPanel
      entries={entries}
      prices={{ climbing: settings.prices.climbing, camping: settings.prices.camping }}
      canDelete={session.user.role === "administrador"}
    />
  )
}
