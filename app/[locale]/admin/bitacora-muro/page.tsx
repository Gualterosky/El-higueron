import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminWallLogPanel, type WallLogRoute } from "@/components/admin/admin-wall-log-panel"
import { MURO_ROUTES } from "@/lib/muro/routes"
import { getRouteBoltCount } from "@/lib/muro/bitacora/types"
import { getWallLogEntries } from "@/lib/muro/bitacora/queries"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function AdminWallLogPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const entries = await getWallLogEntries()
  const routes: WallLogRoute[] = MURO_ROUTES.map((route) => ({
    id: route.id,
    level: route.level,
    boltCount: getRouteBoltCount(route),
  }))

  return <AdminWallLogPanel routes={routes} entries={entries} />
}
