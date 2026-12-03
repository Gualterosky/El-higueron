import { randomUUID } from "node:crypto"
import { and, asc, eq, gte, lt, sql } from "drizzle-orm"
import { bogotaToday } from "@/lib/date"
import type { db as appDb } from "@/lib/db"
import { reservation, siteSettings } from "@/lib/db/schema"

/**
 * Cancelling one's own booking and releasing pending requests that nobody
 * confirmed. The rules live in two functions of the database (migration 0029), so
 * checking and changing happen at once. Not a Server Action on purpose.
 */

type Deps = { db: Pick<typeof appDb, "select" | "execute"> }

async function changed({ db }: Deps, query: ReturnType<typeof sql>): Promise<boolean> {
  const result = await db.execute(query)
  return Boolean((result.rows[0] as { changed?: boolean } | undefined)?.changed)
}

/** False when it is not theirs, the email is not proved, or it is too late. */
export function cancelOwnReservation(
  deps: Deps,
  input: { reservationId: string; userId: string },
): Promise<boolean> {
  return changed(
    deps,
    sql`select cancel_camping_by_visitor(${input.reservationId}, ${input.userId}, ${randomUUID()}) as changed`,
  )
}

/** Hours that a request can wait, or null when nothing is released. */
export async function getPendingReservationHours({ db }: Deps): Promise<number | null> {
  const [row] = await db
    .select({ hours: siteSettings.pendingReservationHours })
    .from(siteSettings)
    .where(eq(siteSettings.id, "default"))
    .limit(1)
  return row?.hours ?? null
}

/** Called by the hourly cron. Returns the ids of what it released. */
export async function releaseOldPendingReservations(deps: Deps, limit = 10): Promise<string[]> {
  const hours = await getPendingReservationHours(deps)
  if (hours === null) return []
  const candidates = await deps.db
    .select({ id: reservation.id })
    .from(reservation)
    .where(
      and(
        eq(reservation.type, "camping"),
        eq(reservation.status, "pending"),
        lt(reservation.createdAt, sql`now() - make_interval(hours => ${hours}::int)`),
        // Past dates hold no places: cancelling them would only send an odd email.
        gte(reservation.arrivalDate, bogotaToday()),
      ),
    )
    .orderBy(asc(reservation.createdAt))
    .limit(limit)

  const released: string[] = []
  for (const { id } of candidates) {
    try {
      const done = await changed(deps, sql`select expire_camping_reservation(${id}, ${randomUUID()}) as changed`)
      if (done) released.push(id)
    } catch (error) {
      // One broken booking must not stop the rest.
      console.error("[reservas] a pending request could not be released:", id, error)
    }
  }
  return released
}
