import { Resend } from "resend"

export const EMAIL_FROM = "El Higuerón <notificaciones@elhigueron.xyz>"

/** Reservation sender is opt-in until the reservas@ inbox/forwarding and delivery are verified. */
export function getReservationEmailFrom(): string {
  return process.env.RESERVAS_EMAIL_FROM?.trim() || EMAIL_FROM
}

let client: Resend | null = null

/** Lazy Resend client. Returns null when RESEND_API_KEY is not configured so
 *  local/dev environments without the key keep working (emails are skipped). */
export function getResend(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return null
  client ??= new Resend(apiKey)
  return client
}

/** Public origin used to build links inside emails (no trailing slash). */
export function getSiteUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "https://elhigueron.xyz"
  try {
    const parsed = new URL(url)
    const local = ["localhost", "127.0.0.1"].includes(parsed.hostname)
    if (parsed.protocol === "https:" || (parsed.protocol === "http:" && local)) {
      return parsed.origin
    }
  } catch {
    // Invalid configuration must not create unsafe links in outgoing email.
  }
  return "https://elhigueron.xyz"
}

export function getAdminNotificationEmail(): string | null {
  return process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || null
}

export type SendEmailInput = {
  to: string | string[]
  subject: string
  html: string
  from?: string
  replyTo?: string
  idempotencyKey?: string
}

/** Sends one email. Never throws: failures are logged and reported as `false`. */
export async function sendEmail({ to, subject, html, from, replyTo, idempotencyKey }: SendEmailInput): Promise<boolean> {
  const resend = getResend()
  if (!resend) {
    console.warn("[email] RESEND_API_KEY not set; skipping email:", subject)
    return false
  }

  try {
    const { error } = await resend.emails.send(
      {
        from: from ?? EMAIL_FROM,
        to,
        subject,
        html,
        ...(replyTo ? { replyTo } : {}),
      },
      idempotencyKey ? { idempotencyKey } : undefined,
    )
    if (error) {
      console.error("[email] Resend rejected email:", error)
      return false
    }
    return true
  } catch (error) {
    console.error("[email] sendEmail failed:", error)
    return false
  }
}
