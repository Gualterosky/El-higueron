import { desc, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { user, visitorEntry } from "@/lib/db/schema"
import { isVisitorActivity, type VisitorEntryRow } from "@/lib/ingresos/types"

/**
 * Every visitor entry, newest first, for the admin/staff "Ingresos" panel. The
 * history and the analytics filter these rows in the browser (like equipment
 * rentals); a group per row keeps this small (a few thousand rows a year).
 */
export async function getAllVisitorEntries(): Promise<VisitorEntryRow[]> {
  const rows = await db
    .select({
      id: visitorEntry.id,
      activity: visitorEntry.activity,
      people: visitorEntry.people,
      climbers: visitorEntry.climbers,
      entryDate: visitorEntry.entryDate,
      entryTime: visitorEntry.entryTime,
      departureDate: visitorEntry.departureDate,
      nights: visitorEntry.nights,
      unitPrice: visitorEntry.unitPrice,
      expectedTotal: visitorEntry.expectedTotal,
      amountPaid: visitorEntry.amountPaid,
      notes: visitorEntry.notes,
      registeredByName: user.name,
      createdAt: visitorEntry.createdAt,
    })
    .from(visitorEntry)
    .leftJoin(user, eq(visitorEntry.registeredByUserId, user.id))
    .orderBy(desc(visitorEntry.entryDate), desc(visitorEntry.entryTime), desc(visitorEntry.createdAt))

  return rows.map((row) => ({
    ...row,
    activity: isVisitorActivity(row.activity) ? row.activity : "escalada",
    createdAt: row.createdAt.toISOString(),
  }))
}
