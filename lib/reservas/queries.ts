import { and, count, desc, eq, gte, ilike, inArray, or, type SQL } from "drizzle-orm"
import { db } from "@/lib/db"
import { reservation, reservationNotification, reservationStatusHistory, user } from "@/lib/db/schema"
import { getNightOccupancy, getUpcomingOccupancy, type NightOccupancy } from "@/lib/reservas/occupancy"
import { bogotaToday } from "@/lib/date"
import { listCampingNights } from "@/lib/reservas/pricing"

export type ReservationRow = typeof reservation.$inferSelect

export type ReservationView = ReservationRow & {
  customerEmailStatus: string | null
  notificationIssues: number
  notifications: { kind: string; status: string; attempts: number; lastError: string | null }[]
  changes: { previousStatus: string; nextStatus: string; reason: string | null; actorName: string | null; at: Date }[]
}

export type ReservationPage = {
  rows: ReservationView[]
  total: number
  page: number
  pageSize: number
  occupancy: NightOccupancy[]
  upcoming: NightOccupancy[]
}

export async function getReservationsPage(input: {
  status?: "all" | "pending" | "confirmed" | "cancelled" | "upcoming"
  search?: string
  page?: number
} = {}): Promise<ReservationPage> {
  const pageSize = 20
  const page = Number.isInteger(input.page) ? Math.max(1, Math.min(10000, input.page!)) : 1
  const filters: SQL[] = []
  if (input.status === "upcoming") {
    filters.push(gte(reservation.arrivalDate, bogotaToday()))
    filters.push(inArray(reservation.status, ["pending", "confirmed"]))
  } else if (input.status && input.status !== "all") {
    filters.push(eq(reservation.status, input.status))
  }
  const search = input.search?.trim().slice(0, 100)
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`
    filters.push(or(
      ilike(reservation.name, pattern),
      ilike(reservation.contactInfo, pattern),
      ilike(reservation.id, pattern),
    )!)
  }
  const where = filters.length ? and(...filters) : undefined
  const [[totalRow], rows, upcoming] = await Promise.all([
    db.select({ total: count() }).from(reservation).where(where),
    db.select().from(reservation).where(where)
      .orderBy(desc(reservation.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
    getUpcomingOccupancy(),
  ])
  const ids = rows.map((row) => row.id)
  if (!ids.length) return { rows: [], total: totalRow.total, page, pageSize, occupancy: [], upcoming }
  const [notifications, history] = await Promise.all([
    db.select({ reservationId: reservationNotification.reservationId,
      kind: reservationNotification.kind, status: reservationNotification.status,
      attempts: reservationNotification.attempts, lastError: reservationNotification.lastError })
      .from(reservationNotification).where(inArray(reservationNotification.reservationId, ids)),
    db.select({ reservationId: reservationStatusHistory.reservationId,
      previousStatus: reservationStatusHistory.previousStatus,
      nextStatus: reservationStatusHistory.nextStatus,
      reason: reservationStatusHistory.reason,
      actorName: user.name, at: reservationStatusHistory.createdAt })
      .from(reservationStatusHistory).leftJoin(user, eq(reservationStatusHistory.actorUserId, user.id))
      .where(inArray(reservationStatusHistory.reservationId, ids))
      .orderBy(desc(reservationStatusHistory.createdAt)),
  ])
  const dates = rows.flatMap((row) => row.type === "camping" && row.nights && row.departureDate
    ? listCampingNights(row.arrivalDate, row.nights) : [])
  const occupancy = await getNightOccupancy(dates)
  const noticesById = Object.groupBy(notifications, (n) => n.reservationId)
  const changesById = Object.groupBy(history, (entry) => entry.reservationId)
  return {
    rows: rows.map((row) => {
      const notices = noticesById[row.id] ?? []
      return {
        ...row,
        customerEmailStatus: notices.find((n) => n.kind === "pre_customer")?.status ?? null,
        notificationIssues: notices.filter((n) => n.status !== "sent" && n.status !== "obsolete").length,
        notifications: notices.map((n) => ({
          kind: n.kind, status: n.status, attempts: n.attempts, lastError: n.lastError,
        })),
        changes: changesById[row.id] ?? [],
      }
    }),
    total: totalRow.total, page, pageSize, occupancy, upcoming,
  }
}
