import type { ReservationTotals } from "@/lib/reservas/pricing"
import { resolveEmailLocale } from "./labels"
import { getAdminNotificationEmail, getSiteUrl, sendEmail } from "./resend"
import { buildReservationEmails } from "./templates"

export type ReservationNotificationInput = {
  locale?: string
  name: string
  email: string | null
  phone: string | null
  people: number
  arrivalDate: string
  departureDate: string
  nights: number
  tents: number
  entryPricePerPersonNight: number
  tentPricePerNight: number | null
  notes: string | null
  totals: ReservationTotals
}

/**
 * Sends the camping reservation emails: always the admin (flagging when the
 * customer left only a phone) and a summary copy to the customer when they gave
 * an email. Never throws — a mail failure must not revert the reservation.
 */
export async function sendReservationNotifications(input: ReservationNotificationInput): Promise<void> {
  try {
    const emails = buildReservationEmails({
      ...input,
      locale: resolveEmailLocale(input.locale),
      siteUrl: getSiteUrl(),
    })

    const jobs: Promise<boolean>[] = [
      sendEmail({
        to: getAdminNotificationEmail(),
        subject: emails.admin.subject,
        html: emails.admin.html,
        ...(input.email ? { replyTo: input.email } : {}),
      }),
    ]
    if (input.email && emails.customer) {
      jobs.push(sendEmail({ to: input.email, subject: emails.customer.subject, html: emails.customer.html }))
    }
    await Promise.allSettled(jobs)
  } catch (error) {
    console.error("[email] sendReservationNotifications failed:", error)
  }
}
