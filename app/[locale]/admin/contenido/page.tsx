import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminContentPanel } from "@/components/admin/admin-content-panel"
import { getSiteSettings } from "@/lib/site-settings"
import { getAnnouncement } from "@/lib/announcement/queries"
import { getUpcomingOccupancy } from "@/lib/reservas/occupancy"
import { getPendingReservationHours } from "@/lib/reservas/release"
import { db } from "@/lib/db"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function AdminContentPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const [settings, announcement, upcomingOccupancy, pendingHours] = await Promise.all([
    getSiteSettings(),
    getAnnouncement(),
    getUpcomingOccupancy(7),
    getPendingReservationHours({ db }).catch((error: unknown) => {
      // The rest of the page must work without migration 0029.
      console.error("[reservas] getPendingReservationHours failed:", error)
      return null
    }),
  ])

  return (
    <AdminContentPanel
      initialMaintenance={settings.maintenanceMode}
      initialHidden={settings.hiddenSections}
      initialSeason={settings.season}
      initialPrices={settings.prices}
      initialOpeningHours={settings.openingHours}
      initialCampingCapacity={settings.campingCapacityPerNight}
      initialPendingHours={pendingHours}
      upcomingOccupancy={upcomingOccupancy}
      initialAnnouncement={announcement}
    />
  )
}
