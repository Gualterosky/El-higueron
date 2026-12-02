import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminErrorsPanel } from "@/components/admin/admin-errors-panel"
import { hasDatabaseError } from "@/lib/reservas/db-errors"
import { listErrorEvents } from "@/lib/monitoring/store"

type Props = {
  params: Promise<{ locale: string }>
}

/** null while the migration that creates the table has not been applied. */
async function loadEvents() {
  try {
    return await listErrorEvents()
  } catch (error) {
    if (hasDatabaseError(error, "does not exist")) return null
    throw error
  }
}

export default async function AdminErrorsPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])

  return <AdminErrorsPanel events={await loadEvents()} />
}
