import { randomUUID } from "node:crypto"
import { and, asc, eq, gte, lt, or, sql } from "drizzle-orm"
import { bogotaToday } from "@/lib/date"
import type { db as appDb } from "@/lib/db"
import { reservation } from "@/lib/db/schema"
import { getBookingRules } from "@/lib/reservas/rules"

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

/**
 * Called by the hourly cron. Returns the ids of what it released. Groups (migration 0041) wait
 * their own hours; expire_camping_reservation makes the final decision with the row locked.
 */
export async function releaseOldPendingReservations(deps: Deps, limit = 10): Promise<string[]> {
  const rules = await getBookingRules(deps)
  const olderThan = (hours: number) => lt(reservation.createdAt, sql`now() - make_interval(hours => ${hours}::int)`)
  const { groupSize, groupPendingHours, pendingHours } = rules
  const hasGroupRule = groupSize !== null && groupPendingHours !== null
  const groupRule = hasGroupRule
    ? and(gte(reservation.numberOfPeople, groupSize), olderThan(groupPendingHours))
    : undefined
  const normalRule = pendingHours !== null
    ? and(...(hasGroupRule ? [lt(reservation.numberOfPeople, groupSize)] : []), olderThan(pendingHours))
    : undefined
  const due = [groupRule, normalRule].filter((rule) => rule !== undefined)
  if (due.length === 0) return []
  const candidates = await deps.db
    .select({ id: reservation.id })
    .from(reservation)
    .where(
      and(
        eq(reservation.type, "camping"),
        eq(reservation.status, "pending"),
        or(...due),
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
