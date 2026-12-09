"use server"

import { after } from "next/server"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { closeAccount, type CloseAccountError } from "@/lib/auth/close-account"
import { isEmailCode } from "@/lib/auth/email-code-format"
import { getAuthorizedSession } from "@/lib/auth/guards"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import {
  completePasswordChange,
  findRecoverableAccount,
  recoverPassword,
  type PasswordChangeError,
} from "@/lib/auth/password-recovery"
import { ROLES } from "@/lib/auth/roles"
import { getNoticeEmail, sendSecurityNotice } from "@/lib/auth/security-notice"
import { sendEmailCode } from "@/lib/auth/send-email-code"
import { closeSessions, normalizeSessionLabel, renameSession } from "@/lib/auth/sessions"
import { normalizeEmail } from "@/lib/contacts/normalize"
import { db } from "@/lib/db"
import { isRateLimited } from "@/lib/rate-limit/guard"

/** Password, sessions and closing of one's own account. The id always comes from the session. */

// ── "I forgot my password" ───────────────────────────────────────────────────

export type RequestRecoveryResult =
  | { ok: true }
  | { ok: false; error: "validation" | "rate_limited" }

/** Answers the same, and takes the same time, whether or not the account exists. */
export async function requestPasswordRecovery(input: {
  email: string
  locale?: string
}): Promise<RequestRecoveryResult> {
  const email = typeof input?.email === "string" ? normalizeEmail(input.email.slice(0, 200)) : null
  if (!email) return { ok: false, error: "validation" }
  if (await isRateLimited("codigo_correo", [email])) return { ok: false, error: "rate_limited" }

  after(async () => {
    try {
      const account = await findRecoverableAccount({ db }, email)
      if (!account) return
      await sendEmailCode({
        purpose: "recuperar",
        email,
        userId: account.id,
        locale: input.locale === "en" ? "en" : "es",
      })
    } catch (error) {
      console.error("[auth] a recovery code could not be sent:", error)
    }
  })
  return { ok: true }
}

export type ConfirmRecoveryResult =
  | { ok: true }
  | { ok: false; error: "invalid_code" | "too_short" | "too_long" | "rate_limited" | "failed" }

export async function confirmPasswordRecovery(input: {
  email: string
  code: string
  newPassword: string
  locale?: string
}): Promise<ConfirmRecoveryResult> {
  const { newPassword } = input ?? {}
  if (typeof newPassword !== "string" || newPassword.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: "too_short" }
  }
  if (newPassword.length > MAX_PASSWORD_LENGTH) return { ok: false, error: "too_long" }
  const email = typeof input.email === "string" ? normalizeEmail(input.email.slice(0, 200)) : null
  if (!email || !isEmailCode(input.code)) return { ok: false, error: "invalid_code" }
  if (await isRateLimited("verificacion", [email])) return { ok: false, error: "rate_limited" }

  try {
    const result = await recoverPassword({ auth, db }, { email, code: input.code, newPassword })
    if (!result.ok) return result
    sendSecurityNotice(email, "password_changed", input.locale)
    return { ok: true }
  } catch (error) {
    console.error("[auth] confirmPasswordRecovery failed:", error)
    return { ok: false, error: "failed" }
  }
}

// ── Change the password in "My profile" ──────────────────────────────────────

export type ChangeMyPasswordResult =
  | { ok: true }
  | { ok: false; error: PasswordChangeError | "unauthorized" | "rate_limited" | "failed" }

export async function changeMyPassword(input: {
  currentPassword: string
  newPassword: string
  locale?: string
}): Promise<ChangeMyPasswordResult> {
  const session = await getAuthorizedSession(ROLES)
  if (!session) return { ok: false, error: "unauthorized" }
  // Also for the team: a stolen session must not be used to guess the password.
  if (await isRateLimited("clave", [session.user.email], { includeTeam: true })) {
    return { ok: false, error: "rate_limited" }
  }

  try {
    const error = await completePasswordChange(
      { auth, db },
      {
        userId: session.user.id,
        currentPassword: input?.currentPassword,
        newPassword: input?.newPassword,
        headers: await headers(),
      },
    )
    if (error) return { ok: false, error }
    sendSecurityNotice(await getNoticeEmail(session.user.id), "password_changed", input.locale)
    return { ok: true }
  } catch (error) {
    console.error("[auth] changeMyPassword failed:", error)
    return { ok: false, error: "failed" }
  }
}

// ── Open sessions ────────────────────────────────────────────────────────────

export type CloseSessionsResult = { ok: true } | { ok: false; error: "unauthorized" | "failed" }

/** Without `id`, closes every session except this one. */
export async function closeMySessions(id?: string): Promise<CloseSessionsResult> {
  const session = await getAuthorizedSession(ROLES)
  if (!session) return { ok: false, error: "unauthorized" }
  if (!z.string().min(1).max(100).optional().safeParse(id).success) return { ok: false, error: "failed" }

  try {
    await closeSessions({ db }, { userId: session.user.id, currentId: session.session.id, id })
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[auth] closeMySessions failed:", error)
    return { ok: false, error: "failed" }
  }
}

export type RenameSessionResult =
  | { ok: true }
  | { ok: false; error: "unauthorized" | "too_long" | "not_found" | "rate_limited" | "failed" }

/** Names one of the person's sessions ("Motorola 24"). An empty name removes it. */
export async function renameMySession(input: { id: string; label: string }): Promise<RenameSessionResult> {
  const session = await getAuthorizedSession(ROLES)
  if (!session) return { ok: false, error: "unauthorized" }
  if (!z.string().min(1).max(100).safeParse(input?.id).success) return { ok: false, error: "not_found" }
  const label = normalizeSessionLabel(input.label)
  if (label === null) return { ok: false, error: "too_long" }
  if (await isRateLimited("perfil", [session.user.email])) return { ok: false, error: "rate_limited" }

  try {
    const renamed = await renameSession({ db }, { userId: session.user.id, id: input.id, label })
    if (!renamed) return { ok: false, error: "not_found" }
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[auth] renameMySession failed:", error)
    return { ok: false, error: "failed" }
  }
}

// ── Close the account ────────────────────────────────────────────────────────

export type CloseMyAccountResult =
  | { ok: true; deleteAt: Date }
  | { ok: false; error: CloseAccountError | "unauthorized" | "rate_limited" | "failed" }

/** Blocks the account for 30 days. Signing in again before that cancels it. */
export async function closeMyAccount(input: {
  password: string
  locale?: string
}): Promise<CloseMyAccountResult> {
  const session = await getAuthorizedSession(["visitante"])
  if (!session) return { ok: false, error: "unauthorized" }
  const parsed = z.string().min(1).max(MAX_PASSWORD_LENGTH).safeParse(input?.password)
  if (!parsed.success) return { ok: false, error: "invalid_password" }
  if (await isRateLimited("clave", [session.user.email])) return { ok: false, error: "rate_limited" }

  try {
    const noticeEmail = await getNoticeEmail(session.user.id)
    const locale = input.locale === "en" ? "en" : "es"
    const result = await closeAccount({ auth, db }, { userId: session.user.id, password: parsed.data, locale })
    if (!result.ok) return result
    sendSecurityNotice(noticeEmail, "account_closed", locale, result.deleteAt)
    return result
  } catch (error) {
    console.error("[auth] closeMyAccount failed:", error)
    return { ok: false, error: "failed" }
  }
}
