/**
 * Reservation vocabulary shared between the form (client), the server action and
 * the admin panel. `text` columns in Postgres are not enums, so these lists are
 * the only thing keeping the values consistent.
 */

/** Value actually stored in `reservation.type`. Only "camping" is accepted for new
 *  bookings; "muro"/"boulder" remain so legacy rows keep rendering in the admin panel. */
export const RESERVATION_TYPES = ["camping", "muro", "boulder"] as const

export const RESERVATION_STATUSES = ["pending", "confirmed", "cancelled"] as const

/** How long a request can wait before its places are released. */
export const PENDING_HOURS_OPTIONS = [24, 48, 72, 168] as const

/** Stored in `reservation_status_history.reason` by the database functions. */
export const SYSTEM_CANCEL_REASONS = ["cancelled_by_visitor", "expired"] as const

export type ReservationStatus = (typeof RESERVATION_STATUSES)[number]

export function isReservationStatus(value: string): value is ReservationStatus {
  return (RESERVATION_STATUSES as readonly string[]).includes(value)
}
