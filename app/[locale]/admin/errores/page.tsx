import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { BackupStatusCard } from "@/components/admin/backup-status-card"
import { SecurityAlertsCard } from "@/components/admin/security-alerts-card"
import { AdminErrorsPanel } from "@/components/admin/admin-errors-panel"
import { getBackupStatus } from "@/lib/backup/automatic"
import { listSecurityAlerts } from "@/lib/auth/security-alerts"
import { db } from "@/lib/db"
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

/** null while the migration that creates the table has not been applied. */
async function loadAlerts() {
  try {
    return await listSecurityAlerts(db)
  } catch (error) {
    if (hasDatabaseError(error, "does not exist")) return null
    throw error
  }
}

export default async function AdminErrorsPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])

  const [events, backups, alerts] = await Promise.all([loadEvents(), getBackupStatus(), loadAlerts()])

  return (
    <>
      <SecurityAlertsCard alerts={alerts} />
      <BackupStatusCard status={backups} />
      <AdminErrorsPanel events={events} />
    </>
  )
}
