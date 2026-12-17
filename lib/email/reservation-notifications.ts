import type { ReservationRow } from "@/lib/reservas/queries"
import { calcReservationTotals } from "@/lib/reservas/pricing"
import type { NightOccupancy } from "@/lib/reservas/occupancy"
import { getEquipmentCategories } from "@/lib/equipos/category-queries"
import type { EmailLocale } from "./templates"
import { getAdminNotificationEmail, getReservationEmailFrom, getSiteUrl, sendEmail } from "./resend"
import {
  buildReservationEmails,
  buildReservationReleasedAdminEmail,
  buildReservationStatusEmail,
} from "./templates"

export const RESERVATION_NOTIFICATION_KINDS = [
  "pre_admin",
  "pre_customer",
  "confirmed",
  "cancelled",
  "expired",
  "cancelled_admin",
  "expired_admin",
] as const

export type ReservationNotificationKind = (typeof RESERVATION_NOTIFICATION_KINDS)[number]

/** The team reads them; every other one goes to the customer. */
const ADMIN_KINDS: readonly ReservationNotificationKind[] = ["pre_admin", "cancelled_admin", "expired_admin"]

export async function sendReservationNotification(
  booking: ReservationRow,
  kind: ReservationNotificationKind,
  occupancy: NightOccupancy[],
): Promise<boolean> {
  if (!booking.departureDate || !booking.nights) return false
  const locale: EmailLocale = booking.locale === "en" ? "en" : "es"
  const entryPricePerPersonNight = booking.entryPricePerPersonNight ?? 0
  const data = {
    locale,
    siteUrl: getSiteUrl(),
    name: booking.name,
    email: booking.contactEmail,
    phone: booking.contactPhone,
    people: booking.numberOfPeople,
    arrivalDate: booking.arrivalDate,
    departureDate: booking.departureDate,
    nights: booking.nights,
    tents: booking.tentCount,
    entryPricePerPersonNight,
    tentPricePerNight: booking.tentPricePerNight,
    combos: booking.combos ?? [],
    categories: booking.combos?.length ? await getEquipmentCategories() : undefined,
    notes: booking.notes,
    totals: calcReservationTotals({
      people: booking.numberOfPeople, nights: booking.nights, tents: booking.tentCount,
      entryPricePerPersonNight, tentPricePerNight: booking.tentPricePerNight,
      combos: booking.combos ?? [],
    }),
    occupancy,
  }
  const isAdmin = ADMIN_KINDS.includes(kind)
  const render = () => {
    switch (kind) {
      case "pre_admin":
        return buildReservationEmails(data).admin
      case "pre_customer":
        return buildReservationEmails(data).customer
      case "cancelled_admin":
      case "expired_admin":
        return buildReservationReleasedAdminEmail({ ...data, kind })
      default:
        return buildReservationStatusEmail({ ...data, status: kind })
    }
  }
  const rendered = render()
  const recipient = isAdmin ? getAdminNotificationEmail() : booking.contactEmail
  if (!rendered || !recipient) return false
  return sendEmail({
    to: recipient, subject: rendered.subject, html: rendered.html,
    from: getReservationEmailFrom(),
    replyTo: isAdmin ? booking.contactEmail ?? undefined : undefined,
    idempotencyKey: `${booking.id}:${kind}`,
  })
}
