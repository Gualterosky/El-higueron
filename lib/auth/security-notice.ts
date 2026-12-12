import "server-only"
import { eq } from "drizzle-orm"
import { after } from "next/server"
import { isPhoneAccountEmail } from "@/lib/auth/phone-account"
import { db } from "@/lib/db"
import { user } from "@/lib/db/schema"
import { resolveEmailLocale } from "@/lib/email/labels"
import { getSiteUrl, sendEmail } from "@/lib/email/resend"
import { buildSecurityEmail, type SecurityEvent } from "@/lib/email/security-template"

/** Where the notices of an account go: only to an email its owner has proved. */
export async function getNoticeEmail(userId: string): Promise<string | null> {
  try {
    const [row] = await db
      .select({ email: user.email, emailVerified: user.emailVerified })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1)
    return row && row.emailVerified && !isPhoneAccountEmail(row.email) ? row.email : null
  } catch (error) {
    // The change itself matters more than its notice.
    console.error("[auth] the email of a security notice could not be read:", error)
    return null
  }
}

/** Sends the notice after answering the person. Never throws. */
export function sendSecurityNotice(to: string | null, event: SecurityEvent, locale?: string, deleteAt?: Date): void {
  if (!to) return
  const { subject, html } = buildSecurityEmail({
    locale: resolveEmailLocale(locale),
    event,
    at: new Date(),
    deleteAt,
    siteUrl: getSiteUrl(),
  })
  after(async () => {
    if (!(await sendEmail({ to, subject, html }))) {
      console.error(`[auth] a security notice could not be sent: ${event}`)
    }
  })
}

/**
 * Same as sendSecurityNotice, but the answer waits for the email to leave. For the places
 * where a quicker answer would tell something (registration: an account that exists gets
 * this notice, a new email gets a code, and both must take about the same).
 */
export async function sendSecurityNoticeNow(to: string, event: SecurityEvent, locale?: string): Promise<void> {
  const { subject, html } = buildSecurityEmail({
    locale: resolveEmailLocale(locale),
    event,
    at: new Date(),
    siteUrl: getSiteUrl(),
  })
  try {
    if (!(await sendEmail({ to, subject, html }))) console.error(`[auth] a security notice could not be sent: ${event}`)
  } catch (error) {
    console.error(`[auth] a security notice could not be sent: ${event}`, error)
  }
}
