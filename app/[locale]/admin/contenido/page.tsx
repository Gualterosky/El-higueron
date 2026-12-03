import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminContentPanel } from "@/components/admin/admin-content-panel"
import { getSiteSettings } from "@/lib/site-settings"
import { getAnnouncement } from "@/lib/announcement/queries"
import { getUpcomingOccupancy } from "@/lib/reservas/occupancy"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function AdminContentPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const [settings, announcement, upcomingOccupancy] = await Promise.all([
    getSiteSettings(),
    getAnnouncement(),
    getUpcomingOccupancy(7),
  ])

  return (
    <AdminContentPanel
      initialMaintenance={settings.maintenanceMode}
      initialHidden={settings.hiddenSections}
      initialSeason={settings.season}
      initialPrices={settings.prices}
      initialCampingCapacity={settings.campingCapacityPerNight}
      upcomingOccupancy={upcomingOccupancy}
      initialAnnouncement={announcement}
    />
  )
}
