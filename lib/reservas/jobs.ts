import "server-only"
import { and, asc, eq, inArray, isNotNull, or, sql } from "drizzle-orm"
import { after } from "next/server"
import { db } from "@/lib/db"
import { reservation, reservationNotification } from "@/lib/db/schema"
import { isCalendarSyncEnabled, syncCalendarEvent } from "@/lib/calendar/google-calendar"
import {
  RESERVATION_NOTIFICATION_KINDS,
  sendReservationNotification,
  type ReservationNotificationKind,
} from "@/lib/email/reservation-notifications"
import { getNightOccupancy } from "@/lib/reservas/occupancy"
import { listCampingNights } from "@/lib/reservas/pricing"
import { reconcileCalendarJob } from "@/lib/reservas/calendar-reconciliation"

async function sendQueuedNotification(id: string, reservationId: string) {
  if (!process.env.RESEND_API_KEY) return
  // A short DB lease prevents two workers from sending the same notification.
  const claimed = await db.execute(sql<{ id: string; kind: string }>`
    UPDATE reservation_notification SET
      locked_until = now() + interval '2 minutes', attempts = attempts + 1
    WHERE id = ${id} AND status IN ('pending', 'failed', 'skipped')
      AND attempts < 3 AND (locked_until IS NULL OR locked_until < now())
    RETURNING id, kind
  `)
  const job = claimed.rows[0]
  if (!job) return
  const [booking] = await db.select().from(reservation).where(eq(reservation.id, reservationId)).limit(1)
  const kind = job.kind as ReservationNotificationKind
  if (!booking || !RESERVATION_NOTIFICATION_KINDS.includes(kind) ||
    (kind.startsWith("pre_") && booking.status !== "pending") ||
    (kind === "confirmed" && booking.status !== "confirmed")) {
    await db.update(reservationNotification).set({ status: "obsolete", lockedUntil: null })
      .where(eq(reservationNotification.id, id))
    return
  }
  try {
    const occupancy = kind === "pre_admin" && booking.nights
      ? await getNightOccupancy(listCampingNights(booking.arrivalDate, booking.nights))
      : []
    const accepted = await sendReservationNotification(booking, kind, occupancy)
    await db.update(reservationNotification).set({
      status: accepted ? "sent" : "failed",
      sentAt: accepted ? new Date() : null,
      lastError: accepted ? null : "email_provider_rejected",
      lockedUntil: null,
    }).where(eq(reservationNotification.id, id))
  } catch (error) {
    console.error("[reservas] notification failed:", id, error)
    await db.update(reservationNotification).set({
      status: "failed", lastError: "email_provider_failed", lockedUntil: null,
    }).where(eq(reservationNotification.id, id))
  }
}

export async function syncReservationCalendar(id: string): Promise<void> {
  if (!isCalendarSyncEnabled()) return
  await reconcileCalendarJob(
    async () => {
      const [booking] = await db.select().from(reservation).where(eq(reservation.id, id)).limit(1)
      return booking ?? null
    },
    syncCalendarEvent,
    async (booking) => {
      const updated = await db.update(reservation).set({
        calendarSyncStatus: "ok", calendarSyncError: null, calendarSyncedAt: new Date(),
        calendarSyncAttempts: booking.calendarSyncAttempts + 1,
      }).where(and(eq(reservation.id, id), eq(reservation.status, booking.status),
        eq(reservation.calendarSyncStatus, booking.calendarSyncStatus))).returning({ id: reservation.id })
      return updated.length > 0
    },
    async (booking, error) => {
      console.error("[reservas] Calendar synchronization failed:", id, error)
      const message = error instanceof Error ? error.message : ""
      const failure = /^calendar_http_(?:401|403|404|409|429|5\d\d)$/.test(message)
        ? message : message === "calendar_event_id_conflict" ? message : "calendar_auth_or_network_failed"
      await db.update(reservation).set({
        calendarSyncStatus: "failed", calendarSyncError: failure,
        calendarSyncAttempts: booking.calendarSyncAttempts + 1,
      }).where(and(eq(reservation.id, id), eq(reservation.status, booking.status),
        eq(reservation.calendarSyncStatus, booking.calendarSyncStatus)))
    },
  )
}

/** The email the visitor waits for ("we received your request"). Everything else of a new
 *  booking (notice to the team, calendar) is done afterwards by processReservationJobs. */
export async function sendCustomerNotice(reservationId: string): Promise<boolean> {
  const id = `${reservationId}:pre_customer`
  await sendQueuedNotification(id, reservationId)
  const [customer] = await db.select({ status: reservationNotification.status })
    .from(reservationNotification).where(eq(reservationNotification.id, id)).limit(1)
  return customer?.status === "sent"
}

/** Runs the pending notifications and the calendar after the answer was sent. A failure is
 *  retried by the hourly cron. */
export function processReservationJobsLater(reservationId: string): void {
  after(async () => {
    try {
      await processReservationJobs(reservationId)
    } catch (error) {
      console.error("[reservas] notification/sync failed after the answer:", reservationId, error)
    }
  })
}

export async function processReservationJobs(id: string): Promise<{ customerEmailSent: boolean }> {
  const jobs = await db.select().from(reservationNotification)
    .where(eq(reservationNotification.reservationId, id))
    .orderBy(reservationNotification.createdAt)
  for (const job of jobs) {
    if (job.status !== "sent" && job.status !== "obsolete") {
      await sendQueuedNotification(job.id, id)
    }
  }
  await syncReservationCalendar(id)
  const [customer] = await db.select({ status: reservationNotification.status })
    .from(reservationNotification).where(eq(reservationNotification.id, `${id}:pre_customer`)).limit(1)
  return { customerEmailSent: customer?.status === "sent" }
}

/** A protected scheduled route calls this to repair transient external failures. */
export async function processPendingReservationJobs(limit = 20): Promise<number> {
  const [notifications, calendars] = await Promise.all([
    process.env.RESEND_API_KEY
      ? db.select({ reservationId: reservationNotification.reservationId }).from(reservationNotification)
        .where(and(inArray(reservationNotification.status, ["pending", "failed", "skipped"]),
          sql`${reservationNotification.attempts} < 3`,
          sql`(${reservationNotification.lockedUntil} is null or ${reservationNotification.lockedUntil} < now())`))
        .orderBy(asc(reservationNotification.attempts), asc(reservationNotification.createdAt)).limit(limit)
      : Promise.resolve([]),
    isCalendarSyncEnabled()
      ? db.select({ id: reservation.id }).from(reservation)
        .where(and(eq(reservation.type, "camping"), isNotNull(reservation.calendarEventId),
          or(inArray(reservation.calendarSyncStatus, ["pending", "skipped"]),
            and(eq(reservation.calendarSyncStatus, "failed"), sql`${reservation.calendarSyncAttempts} < 5`))))
        .limit(limit)
      : Promise.resolve([]),
  ])
  const ids = [...new Set([...notifications.map((row) => row.reservationId), ...calendars.map((row) => row.id)])]
    .slice(0, limit)
  for (const id of ids) {
    try {
      await processReservationJobs(id)
    } catch (error) {
      console.error("[reservas] background reconciliation failed:", id, error)
    }
  }
  return ids.length
}
