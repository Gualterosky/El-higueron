import { after } from "next/server"
import { normalizeEmail } from "@/lib/contacts/normalize"
import { hashRateLimitKey } from "@/lib/rate-limit/rules"
import { consumeRateLimit } from "@/lib/rate-limit/store"
import { getSiteUrl, sendEmail } from "@/lib/email/resend"
import { escapeHtml } from "@/lib/email/templates"
import { buildErrorEvent, shouldRecord, type ErrorEvent, type ErrorEventInput } from "./event"
import { claimNotification, saveErrorEvent } from "./store"

/**
 * Stores an error and, if ERROR_ALERT_EMAIL is set, emails it. Never throws and
 * never delays the visitor. While it runs, its own failures only reach the log:
 * otherwise an error saving errors would repeat forever.
 */

/** Server errors of one instance per minute: a broken database must not add load. */
const MAX_PER_MINUTE = 30
let windowStart = 0
let reportedInWindow = 0

function hasRoom(): boolean {
  const now = Date.now()
  if (now - windowStart > 60_000) {
    windowStart = now
    reportedInWindow = 0
  }
  reportedInWindow += 1
  return reportedInWindow <= MAX_PER_MINUTE
}

/** Emails of the whole site per hour: many different errors at once send a few. */
const MAX_EMAILS_PER_HOUR = 5

async function notify(event: ErrorEvent): Promise<void> {
  const configured = process.env.ERROR_ALERT_EMAIL?.trim()
  // Anyone can send browser errors, so those never send emails.
  if (!configured || event.source === "client") return
  const to = normalizeEmail(configured)
  if (!to) {
    // A warning, not an error: an error would be recorded as one more failure.
    console.warn("[monitoring] ERROR_ALERT_EMAIL is not a valid email: no alert was sent")
    return
  }
  if (!(await claimNotification(event.fingerprint))) return
  const { allowed } = await consumeRateLimit([
    { key: hashRateLimitKey("error-alert"), max: MAX_EMAILS_PER_HOUR, seconds: 3600 },
  ])
  if (!allowed) return
  await sendEmail({
    to,
    subject: `Error en el sitio: ${event.scope}`,
    html: `<p><strong>${escapeHtml(event.scope)}</strong>${event.path ? ` — ${escapeHtml(event.path)}` : ""}</p>
<p>${escapeHtml(event.message)}</p>
<p><a href="${getSiteUrl()}/es/admin/errores">Ver los errores en el panel</a></p>`,
  })
}

async function record(input: ErrorEventInput): Promise<void> {
  try {
    const event = buildErrorEvent(input)
    const { notify: mustNotify } = await saveErrorEvent(event)
    if (mustNotify) await notify(event)
  } catch {
    // The original error is already in the log. Nothing else can be done here.
  }
}

export function reportError(input: ErrorEventInput): void {
  const { VERCEL_ENV, NEXT_PHASE } = process.env
  if (!shouldRecord(input, { VERCEL_ENV, NEXT_PHASE }) || !hasRoom()) return
  try {
    // Keeps the server alive until it is saved, after answering the visitor.
    after(() => record(input))
  } catch {
    void record(input)
  }
}
