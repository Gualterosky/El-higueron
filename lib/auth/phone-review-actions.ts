"use server"

import { eq } from "drizzle-orm"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { getModeratorSession } from "@/lib/auth/guards"
import {
  closePhoneRequest,
  findPhoneRequest,
  markPhoneRequestReverted,
  PHONE_REJECT_REASONS,
  type PhoneRejectReason,
  type PhoneRequestRow,
} from "@/lib/auth/phone-codes"
import { rejectedMessage, verifiedMessage, whatsappTo } from "@/lib/auth/phone-review-messages"
import { applyVerifiedRequest, releaseUnprovedPhone, revertVerifiedRequest } from "@/lib/auth/phone-verification"
import { getNoticeEmail, sendSecurityNotice } from "@/lib/auth/security-notice"
import { db } from "@/lib/db"
import { user } from "@/lib/db/schema"

/**
 * The team decides phone requests in /admin/verificaciones and /staff/verificaciones
 * (system_architecture.md 35). Administrators and staff; nobody decides their own.
 */

const idSchema = z.string().uuid()

export type ReviewError =
  | "unauthorized"
  | "not_found"
  /** Someone else decided it first. */
  | "decided"
  | "own_request"
  /** The account or its phone changed since the request: reject it. */
  | "gone"
  /** Another account verified this phone meanwhile. */
  | "taken"
  /** A recovery of a phone without an account: it can only be rejected. */
  | "no_account"
  | "validation"
  | "failed"

export type ReviewResult =
  | { ok: true; whatsappLink: string | null }
  | { ok: false; error: ReviewError }

type ReadRequest =
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof getModeratorSession>>>; row: PhoneRequestRow }
  | { ok: false; error: "unauthorized" | "not_found" | "own_request" }

async function readRequest(input: { id: string } | undefined): Promise<ReadRequest> {
  const session = await getModeratorSession()
  if (!session) return { ok: false, error: "unauthorized" }
  const id = idSchema.safeParse(input?.id)
  if (!id.success) return { ok: false, error: "not_found" }
  const row = await findPhoneRequest({ db }, id.data)
  if (!row) return { ok: false, error: "not_found" }
  // Somebody cannot approve the number of their own account.
  if (row.userId === session.user.id) return { ok: false, error: "own_request" }
  return { ok: true, session, row }
}

async function accountName(userId: string | null): Promise<string | null> {
  if (!userId) return null
  const [row] = await db.select({ name: user.name }).from(user).where(eq(user.id, userId)).limit(1)
  return row?.name ?? null
}

/** The code and the number of the WhatsApp message match: apply it. */
export async function verifyPhoneRequestAction(input: { id: string }): Promise<ReviewResult> {
  try {
    const read = await readRequest(input)
    if (!read.ok) return read
    const { session, row } = read
    // A recovery hands over the password of an account: only an administrator approves it.
    if (row.purpose === "recuperar" && session.user.role !== "administrador") {
      return { ok: false, error: "unauthorized" }
    }
    if (row.status !== "pending") return { ok: false, error: "decided" }

    const applied = await applyVerifiedRequest({ auth, db }, row)
    if (!applied.ok) return { ok: false, error: applied.error }
    const closed = await closePhoneRequest(
      { db },
      row.id,
      {
        status: "verified",
        reviewerId: session.user.id,
        previousPhone: applied.previousPhone,
        previousPhoneVerified: applied.previousPhoneVerified,
      },
    )
    if (!closed) return { ok: false, error: "decided" }

    // A new phone is a new way to sign in: the old email must find out.
    if (row.purpose === "perfil") {
      sendSecurityNotice(await getNoticeEmail(applied.userId), "login_changed", row.locale)
    }
    // Its owner must know that somebody can now set a new password (48 h window).
    if (row.purpose === "recuperar") {
      sendSecurityNotice(await getNoticeEmail(applied.userId), "phone_recovery_approved", row.locale)
    }
    const name = (await accountName(applied.userId)) ?? ""
    const text = verifiedMessage({ purpose: row.purpose, name, phone: row.phone, locale: row.locale })
    return { ok: true, whatsappLink: whatsappTo(row.phone, text) }
  } catch (error) {
    console.error("[phone-review] verify failed:", error)
    return { ok: false, error: "failed" }
  }
}

const rejectSchema = z.object({
  reason: z.enum(PHONE_REJECT_REASONS as [PhoneRejectReason, ...PhoneRejectReason[]]),
  note: z.string().trim().max(500).optional(),
})

/** The code does not match, it came from another number, or no message arrived. */
export async function rejectPhoneRequestAction(input: {
  id: string
  reason: PhoneRejectReason
  note?: string
}): Promise<ReviewResult> {
  const parsed = rejectSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  if (parsed.data.reason === "other" && !parsed.data.note) return { ok: false, error: "validation" }

  try {
    const read = await readRequest(input)
    if (!read.ok) return read
    const { session, row } = read
    const closed = await closePhoneRequest({ db }, row.id, {
      status: "rejected",
      reviewerId: session.user.id,
      reason: parsed.data.reason,
      note: parsed.data.note || null,
    })
    if (!closed) return { ok: false, error: "decided" }

    // "Another number" or "no message": whoever typed this phone does not own it. The phone
    // is released so its owner can register it (a code that does not match is a typing
    // mistake of the owner, who tries again).
    if (parsed.data.reason === "other_number" || parsed.data.reason === "no_message") {
      await releaseUnprovedPhone({ auth, db }, row)
    }

    // Without an account nobody is told: that would say which phones have one.
    const name = await accountName(row.userId)
    const link = row.userId ? whatsappTo(row.phone, rejectedMessage({ name, phone: row.phone, locale: row.locale })) : null
    return { ok: true, whatsappLink: link }
  } catch (error) {
    console.error("[phone-review] reject failed:", error)
    return { ok: false, error: "failed" }
  }
}

const revertSchema = z.object({ reason: z.string().trim().min(3).max(500) })

/** "It was not me": undoes a verified request (phone-verification.ts revertVerifiedRequest). */
export async function revertPhoneRequestAction(input: { id: string; reason: string }): Promise<ReviewResult> {
  const parsed = revertSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  try {
    const read = await readRequest(input)
    if (!read.ok) return read
    const { session, row } = read
    // First the status, atomic: two clicks at once undo it only once.
    const marked = await markPhoneRequestReverted({ db }, row.id, {
      reviewerId: session.user.id,
      reason: parsed.data.reason,
    })
    if (!marked) return { ok: false, error: "decided" }
    await revertVerifiedRequest({ auth, db }, row)
    return { ok: true, whatsappLink: null }
  } catch (error) {
    console.error("[phone-review] revert failed:", error)
    return { ok: false, error: "failed" }
  }
}
