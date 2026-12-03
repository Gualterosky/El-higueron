import "server-only"
import {
  CODE_MINUTES,
  createEmailCode,
  discardEmailCode,
  type EmailCodePurpose,
} from "@/lib/auth/email-codes"
import { db } from "@/lib/db"
import { buildCodeEmail } from "@/lib/email/code-template"
import { resolveEmailLocale } from "@/lib/email/labels"
import { getResend, sendEmail } from "@/lib/email/resend"

export type SendCodeResult = { ok: true; id: string } | { ok: false; error: "wait" | "email_failed" }

/** Creates a code and emails it. Check the limits (isRateLimited) before calling it. */
export async function sendEmailCode(input: {
  purpose: EmailCodePurpose
  email: string
  userId?: string
  locale?: string
}): Promise<SendCodeResult> {
  const created = await createEmailCode({ db }, input)
  if (!created.ok) return created

  // Only on a developer's computer without Resend: the code goes to the console.
  if (process.env.NODE_ENV === "development" && !getResend()) {
    console.info(`[auth] code for local tests: ${created.code}`)
    return { ok: true, id: created.id }
  }

  const { subject, html } = buildCodeEmail({
    locale: resolveEmailLocale(input.locale),
    purpose: input.purpose,
    code: created.code,
    minutes: CODE_MINUTES,
  })
  const sent = await sendEmail({
    to: input.email,
    subject,
    html,
    idempotencyKey: `email-code/${created.id}`,
  })
  if (sent) return { ok: true, id: created.id }

  await discardEmailCode({ db }, created.id)
  console.error("[auth] a verification code could not be sent")
  return { ok: false, error: "email_failed" }
}
