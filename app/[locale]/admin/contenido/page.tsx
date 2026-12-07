import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminContentPanel } from "@/components/admin/admin-content-panel"
import { getSiteSettings } from "@/lib/site-settings"
import { getAnnouncement } from "@/lib/announcement/queries"
import { getUpcomingOccupancy } from "@/lib/reservas/occupancy"
import { getBookingRules } from "@/lib/reservas/rules"
import { db } from "@/lib/db"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function AdminContentPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const [settings, announcement, upcomingOccupancy, rules] = await Promise.all([
    getSiteSettings(),
    getAnnouncement(),
    getUpcomingOccupancy(7),
    // Falls back to the defaults while migrations 0029/0041 are pending.
    getBookingRules({ db }),
  ])

  return (
    <AdminContentPanel
      initialMaintenance={settings.maintenanceMode}
      initialHidden={settings.hiddenSections}
      initialSeason={settings.season}
      initialPrices={settings.prices}
      initialOpeningHours={settings.openingHours}
      initialCampingCapacity={settings.campingCapacityPerNight}
      initialPendingHours={rules.pendingHours}
      initialBookingRules={rules}
      upcomingOccupancy={upcomingOccupancy}
      initialAnnouncement={announcement}
    />
  )
}
