import { eq } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { siteSettings } from "@/lib/db/schema"
import { DEFAULT_BOOKING_RULES, type BookingRules } from "@/lib/reservas/types"

/**
 * Booking rules of the web form (migration 0041), read apart from getSiteSettings and never
 * cached: a capacity or release decision must see the current values, and a pending migration
 * must not break the rest of the site. Section 32.4 of system_architecture.md.
 */

type Deps = { db: Pick<typeof appDb, "select"> }

function readable(error: unknown) {
  return error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : error
}

export async function getBookingRules({ db }: Deps): Promise<BookingRules> {
  try {
    const [row] = await db
      .select({
        pendingHours: siteSettings.pendingReservationHours,
        maxOnlineNights: siteSettings.maxOnlineNights,
        maxAdvanceDays: siteSettings.maxAdvanceDays,
        groupSize: siteSettings.groupSize,
        groupPendingHours: siteSettings.groupPendingHours,
      })
      .from(siteSettings)
      .where(eq(siteSettings.id, "default"))
      .limit(1)
    return row ?? DEFAULT_BOOKING_RULES
  } catch (error) {
    console.warn("[reservas] booking rule columns missing (run pnpm db:migrate):", readable(error))
  }
  // Before the max_advance_days migration: the 0041 rules still count.
  try {
    const [row] = await db
      .select({
        pendingHours: siteSettings.pendingReservationHours,
        maxOnlineNights: siteSettings.maxOnlineNights,
        groupSize: siteSettings.groupSize,
        groupPendingHours: siteSettings.groupPendingHours,
      })
      .from(siteSettings)
      .where(eq(siteSettings.id, "default"))
      .limit(1)
    return row ? { ...DEFAULT_BOOKING_RULES, ...row } : DEFAULT_BOOKING_RULES
  } catch (error) {
    console.warn("[reservas] columns of migration 0041 missing:", readable(error))
  }
  // Before 0041: the release setting of 0029 still counts.
  try {
    const [row] = await db
      .select({ pendingHours: siteSettings.pendingReservationHours })
      .from(siteSettings)
      .where(eq(siteSettings.id, "default"))
      .limit(1)
    return { ...DEFAULT_BOOKING_RULES, pendingHours: row?.pendingHours ?? null }
  } catch (error) {
    console.warn("[reservas] booking rules could not be read:", readable(error))
    return DEFAULT_BOOKING_RULES
  }
}
