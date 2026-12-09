"use server"

import { z } from "zod"
import { auth } from "@/lib/auth"
import { getAuthorizedSession } from "@/lib/auth/guards"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { normalizePhoneCode } from "@/lib/auth/phone-code-format"
import { buildPhoneCodeView, type PhoneCodeView } from "@/lib/auth/phone-code-view"
import { createPhoneRequest } from "@/lib/auth/phone-codes"
import {
  findPhoneRecoveryAccount,
  recoverPasswordByPhone,
  requestAccountPhone,
} from "@/lib/auth/phone-verification"
import { ROLES } from "@/lib/auth/roles"
import { getNoticeEmail, sendSecurityNotice } from "@/lib/auth/security-notice"
import { normalizePhone } from "@/lib/contacts/normalize"
import { db } from "@/lib/db"
import { isRateLimited } from "@/lib/rate-limit/guard"

/**
 * What the person does with their phone (system_architecture.md 35). The team decides
 * in phone-review-actions.ts. Registration and "My profile" ask in actions.ts and
 * profile-actions.ts.
 */

const localeSchema = z.string().max(10).optional()

export type AccountPhoneResult =
  | { ok: true }
  | {
      ok: false
      error: "validation" | "unauthorized" | "already_verified" | "own_pending" | "pending" | "rate_limited" | "failed"
    }

/** "Verify my number" in /cuenta: a phone that was rejected or never verified. */
export async function requestAccountPhoneCode(input?: { locale?: string }): Promise<AccountPhoneResult> {
  const session = await getAuthorizedSession(ROLES)
  if (!session) return { ok: false, error: "unauthorized" }
  const locale = localeSchema.safeParse(input?.locale).data
  if (await isRateLimited("codigo_telefono", [session.user.id])) return { ok: false, error: "rate_limited" }

  try {
    const result = await requestAccountPhone({ db }, { userId: session.user.id, locale })
    return result.ok ? { ok: true } : result
  } catch (error) {
    console.error("[auth] requestAccountPhoneCode failed:", error)
    return { ok: false, error: "failed" }
  }
}

// ── "I forgot my password" with the phone ────────────────────────────────────

export type PhoneRecoveryResult =
  | { ok: true; view: PhoneCodeView }
  | { ok: false; error: "validation" | "rate_limited" | "pending" | "failed" }

/** Answers the same whether or not there is an account with that phone. */
export async function requestPhoneRecovery(input: { phone: string; locale?: string }): Promise<PhoneRecoveryResult> {
  const phone = typeof input?.phone === "string" ? normalizePhone(input.phone.slice(0, 40)) : null
  if (!phone) return { ok: false, error: "validation" }
  const locale = localeSchema.safeParse(input.locale).data
  if (await isRateLimited("codigo_telefono", [phone])) return { ok: false, error: "rate_limited" }

  try {
    const account = await findPhoneRecoveryAccount({ db }, phone)
    // Without an account the request exists anyway: the team sees it and rejects it.
    const created = await createPhoneRequest(
      { db },
      { purpose: "recuperar", phone, userId: account?.id ?? null, locale },
    )
    if (!created.ok) return created
    return { ok: true, view: buildPhoneCodeView(created.code, phone, locale) }
  } catch (error) {
    console.error("[auth] requestPhoneRecovery failed:", error)
    return { ok: false, error: "failed" }
  }
}

export type ConfirmPhoneRecoveryResult =
  | { ok: true }
  | { ok: false; error: "invalid_code" | "too_short" | "too_long" | "rate_limited" | "failed" }

/** After the team verified the number: phone + the code that was sent + the new password. */
export async function confirmPhoneRecovery(input: {
  phone: string
  code: string
  newPassword: string
  locale?: string
}): Promise<ConfirmPhoneRecoveryResult> {
  const { newPassword } = input ?? {}
  if (typeof newPassword !== "string" || newPassword.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: "too_short" }
  }
  if (newPassword.length > MAX_PASSWORD_LENGTH) return { ok: false, error: "too_long" }
  const phone = typeof input.phone === "string" ? normalizePhone(input.phone.slice(0, 40)) : null
  const code = normalizePhoneCode(input.code)
  if (!phone || !code) return { ok: false, error: "invalid_code" }
  // Before reading the code: otherwise this could be used to guess it.
  if (await isRateLimited("verificacion", [phone])) return { ok: false, error: "rate_limited" }

  try {
    const result = await recoverPasswordByPhone({ auth, db }, { phone, code, newPassword })
    if (!result.ok) return result
    sendSecurityNotice(await getNoticeEmail(result.userId), "password_changed", input.locale)
    return { ok: true }
  } catch (error) {
    console.error("[auth] confirmPhoneRecovery failed:", error)
    return { ok: false, error: "failed" }
  }
}
