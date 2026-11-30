import type { ReservationRow } from "@/lib/reservas/queries"
import { calcReservationTotals } from "@/lib/reservas/pricing"
import type { NightOccupancy } from "@/lib/reservas/occupancy"
import type { EmailLocale } from "./templates"
import { getAdminNotificationEmail, getReservationEmailFrom, getSiteUrl, sendEmail } from "./resend"
import { buildReservationEmails, buildReservationStatusEmail } from "./templates"

export type ReservationNotificationKind = "pre_admin" | "pre_customer" | "confirmed" | "cancelled"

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
    notes: booking.notes,
    totals: calcReservationTotals({
      people: booking.numberOfPeople, nights: booking.nights, tents: booking.tentCount,
      entryPricePerPersonNight, tentPricePerNight: booking.tentPricePerNight,
    }),
    occupancy,
  }
  const { admin, customer } = buildReservationEmails(data)
  const rendered = kind === "pre_admin" ? admin : kind === "pre_customer" ? customer
    : buildReservationStatusEmail({ ...data, status: kind })
  const recipient = kind === "pre_admin" ? getAdminNotificationEmail() : booking.contactEmail
  if (!rendered || !recipient) return false
  return sendEmail({
    to: recipient, subject: rendered.subject, html: rendered.html,
    from: getReservationEmailFrom(),
    replyTo: kind === "pre_admin" ? booking.contactEmail ?? undefined : undefined,
    idempotencyKey: `${booking.id}:${kind}`,
  })
}
