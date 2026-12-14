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

/** How long a group request can wait (Panel > Contenido, migration 0041). */
export const GROUP_PENDING_HOURS_OPTIONS = [12, 24, 48, 72] as const

/**
 * Rules of the web booking form, edited in Panel > Contenido (migration 0041).
 * More people than the capacity, or more nights, are arranged by WhatsApp.
 */
export type BookingRules = {
  /** Hours any pending request waits before it is released. null = never. */
  pendingHours: number | null
  /** Most nights one request can ask for on the web (1–30). */
  maxOnlineNights: number
  /** How many days ahead an arrival can be asked for on the web. */
  maxAdvanceDays: number
  /** From this many people a request is a group. null = no group rule. */
  groupSize: number | null
  /** Hours a group request waits. null = like any other request. */
  groupPendingHours: number | null
}

export const DEFAULT_BOOKING_RULES: BookingRules = {
  pendingHours: null,
  maxOnlineNights: 7,
  maxAdvanceDays: 180,
  groupSize: 15,
  groupPendingHours: 24,
}

/** Whether a request of this size follows the group rule. */
export function isGroupRequest(people: number, rules: Pick<BookingRules, "groupSize" | "groupPendingHours">): boolean {
  return rules.groupSize !== null && rules.groupPendingHours !== null && people >= rules.groupSize
}

/**
 * A combo asked for in a camping booking (`reservation.combos`, migration 0042). It is a
 * copy taken when the request was sent: later changes to the combo do not change it.
 */
export type ReservationComboLine = {
  comboId: string
  name: string
  quantity: number
  /** Price of one combo per night when the request was sent (COP). */
  pricePerNight: number
  /** The same objects rented one by one, per night; null if one had no price. */
  listPricePerNight: number | null
  /** Tents inside one combo: they count against the tents of each night. */
  tentsPerUnit: number
  parts: { category: string; name: string; quantity: number }[]
}

/** Most different combos in one booking. */
export const MAX_COMBO_LINES = 10

/** Stored in `reservation_status_history.reason` by the database functions. */
export const SYSTEM_CANCEL_REASONS = ["cancelled_by_visitor", "expired"] as const

export type ReservationStatus = (typeof RESERVATION_STATUSES)[number]

export function isReservationStatus(value: string): value is ReservationStatus {
  return (RESERVATION_STATUSES as readonly string[]).includes(value)
}
