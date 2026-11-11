import { desc } from "drizzle-orm"
import { db } from "@/lib/db"
import { wallMaintenanceLog } from "@/lib/db/schema"

export type WallLogEntry = {
  id: string
  routeId: string
  boltNumbers: number[]
  changeDate: string
  anchorType: string | null
  notes: string
}

/** Todas las entradas de la bitácora, más recientes primero. */
export async function getWallLogEntries(): Promise<WallLogEntry[]> {
  return db
    .select({
      id: wallMaintenanceLog.id,
      routeId: wallMaintenanceLog.routeId,
      boltNumbers: wallMaintenanceLog.boltNumbers,
      changeDate: wallMaintenanceLog.changeDate,
      anchorType: wallMaintenanceLog.anchorType,
      notes: wallMaintenanceLog.notes,
    })
    .from(wallMaintenanceLog)
    .orderBy(desc(wallMaintenanceLog.changeDate), desc(wallMaintenanceLog.createdAt))
}
