"use server"

import { eq } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { getAuthorizedSession } from "@/lib/auth/guards"
import { isEmailCode } from "@/lib/auth/email-code-format"
import { consumeEmailCode, type ConsumeCodeResult } from "@/lib/auth/email-codes"
import { isPhoneAccountEmail } from "@/lib/auth/phone-account"
import { checkAccountPassword } from "@/lib/auth/password-recovery"
import { findLatestAccountRequest, hasPendingRequestForPhone } from "@/lib/auth/phone-codes"
import { findPhoneHolder, isPhoneFree, requestProfilePhone } from "@/lib/auth/phone-verification"
import {
  parseProfile,
  updateProfile,
  type ProfileError,
  type ProfileInput,
  type ProfileValues,
} from "@/lib/auth/profile"
import { ROLES } from "@/lib/auth/roles"
import { getNoticeEmail, sendSecurityNotice, sendSecurityNoticeNow } from "@/lib/auth/security-notice"
import { sendEmailCode, type SendCodeResult } from "@/lib/auth/send-email-code"
import { claimVerifiedEmail } from "@/lib/contacts/claim"
import { db } from "@/lib/db"
import { user } from "@/lib/db/schema"
import { isRateLimited } from "@/lib/rate-limit/guard"

export type UpdateProfileResult =
  | { ok: true }
  /** A code was sent to the new email: call again with it. */
  | { ok: false; error: "code_required"; email: string }
  /**
   * The rest was saved. The new phone waits for the team (system_architecture.md 35):
   * the page shows the code to send by WhatsApp.
   */
  | { ok: false; error: "phone_review_required" }
  | {
      ok: false
      error:
        | Exclude<ProfileError, "code_required">
        | Extract<ConsumeCodeResult, { ok: false }>["error"]
        | Extract<SendCodeResult, { ok: false }>["error"]
        /** Another request is waiting for that phone. */
        | "phone_pending"
        /** This account already has a phone waiting for the team. */
        | "phone_own_pending"
        /** Changing the email or the phone asks for the current password. */
        | "password_required"
        | "invalid_password"
        /** Accounts without a password (Google) must have signed in minutes ago. */
        | "recent_login_required"
        | "unauthorized"
        | "rate_limited"
        | "failed"
    }

async function readLogin(userId: string) {
  const [noticeEmail, [row]] = await Promise.all([
    getNoticeEmail(userId),
    db.select({ email: user.email, phone: user.phoneNumber }).from(user).where(eq(user.id, userId)).limit(1),
  ])
  return { noticeEmail, email: row?.email, phone: row?.phone }
}

/** The notice goes to the OLD email: whoever lost the account must find out. */
async function noticeIfLoginChanged(
  userId: string,
  before: Awaited<ReturnType<typeof readLogin>>,
  locale?: string,
) {
  try {
    const now = await readLogin(userId)
    if (now.email !== before.email || now.phone !== before.phone) {
      sendSecurityNotice(before.noticeEmail, "login_changed", locale)
    }
  } catch (error) {
    // The profile is already saved.
    console.error("[profile] the security notice failed:", error)
  }
}

/** An account without a password may change how it signs in only right after signing in. */
const RECENT_SESSION_MINUTES = 15
function isRecentSession(createdAt: Date | undefined, now = new Date()): boolean {
  return Boolean(createdAt) && now.getTime() - createdAt!.getTime() <= RECENT_SESSION_MINUTES * 60 * 1000
}

/** Everyone changes only their own account: the id comes from the session. */
export async function updateMyProfileAction(
  input: ProfileInput & { code?: string; locale?: string; password?: string },
): Promise<UpdateProfileResult> {
  const session = await getAuthorizedSession(ROLES)
  if (!session) return { ok: false, error: "unauthorized" }

  const parsed = parseProfile(input)
  if (!parsed.ok) return { ok: false, error: parsed.error as Exclude<ProfileError, "code_required"> }
  const { values } = parsed
  const userId = session.user.id

  if (await isRateLimited("perfil", [session.user.email])) {
    return { ok: false, error: "rate_limited" }
  }

  try {
    const [current] = await db
      .select({ email: user.email, phone: user.phoneNumber })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1)
    if (!current) return { ok: false, error: "unauthorized" }

    // How people sign in (email or phone) changes only with the current password: a stolen
    // session must not be enough to move the account to another inbox. Accounts without a
    // password (opened with Google) cannot give one; their new email still needs its code.
    const keptEmail = isPhoneAccountEmail(current.email) ? null : current.email
    const changesLogin = (values.email ?? null) !== keptEmail || (values.phone ?? null) !== (current.phone ?? null)
    if (changesLogin) {
      // Same limit as the other password checks, also for the team.
      if (await isRateLimited("clave", [session.user.email], { includeTeam: true })) {
        return { ok: false, error: "rate_limited" }
      }
      const checked = await checkAccountPassword({ auth }, userId, input.password)
      if (checked === "no_password") {
        // Opened with Google: there is no password to ask, so the sign-in itself must be recent.
        if (!isRecentSession(session.session.createdAt)) return { ok: false, error: "recent_login_required" }
      } else if (typeof input.password !== "string" || input.password === "") {
        return { ok: false, error: "password_required" }
      } else if (checked === "invalid") {
        return { ok: false, error: "invalid_password" }
      }
    }

    // A new phone is saved only when the team verifies it (system_architecture.md 35).
    // The rest of the form is saved now, with the phone that the account already has.
    const newPhone = values.phone && values.phone !== current.phone ? values.phone : null
    if (!newPhone) return await saveProfile(userId, values, input)

    if (!isPhoneFree(await findPhoneHolder({ db }, newPhone), userId)) {
      return { ok: false, error: "phone_taken" }
    }
    // Before saving anything: one phone at a time per account, one request per phone.
    if ((await findLatestAccountRequest({ db }, userId))?.status === "pending") {
      return { ok: false, error: "phone_own_pending" }
    }
    if (await hasPendingRequestForPhone({ db }, newPhone)) return { ok: false, error: "phone_pending" }
    const interim = {
      ...values,
      phone: current.phone,
      // Without the old phone, the account keeps its email until the new phone is proved.
      email: values.email ?? (current.phone ? null : keptEmail),
    }
    const saved = await saveProfile(userId, interim, input)
    if (!saved.ok) return saved

    if (await isRateLimited("codigo_telefono", [newPhone])) return { ok: false, error: "rate_limited" }
    const requested = await requestProfilePhone({ db }, { userId, phone: newPhone, locale: input.locale })
    if (requested.ok) return { ok: false, error: "phone_review_required" }
    if (requested.error === "taken") return { ok: false, error: "phone_taken" }
    return { ok: false, error: requested.error === "own_pending" ? "phone_own_pending" : "phone_pending" }
  } catch (error) {
    console.error("[profile] updateMyProfileAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/** Name and email (with its code when it is new). The phone in `values` is not new. */
async function saveProfile(
  userId: string,
  values: ProfileValues,
  input: { code?: string; locale?: string },
): Promise<UpdateProfileResult> {
  const withoutCode = input.code === undefined
  if (withoutCode || !values.email) {
    const before = await readLogin(userId)
    const error = await updateProfile({ db }, userId, values)
    if (!error) {
      await noticeIfLoginChanged(userId, before, input.locale)
      return { ok: true }
    }
    if (error === "email_taken" && values.email) {
      // The same answer as for a free email (it asks for a code): this form must not say who has
      // an account. Its owner is told in their inbox, and no code exists, so confirming fails.
      if (await isRateLimited("codigo_correo", [values.email])) return { ok: false, error: "rate_limited" }
      await sendSecurityNoticeNow(values.email, "email_in_use", input.locale)
      return { ok: false, error: "code_required", email: values.email }
    }
    if (error !== "code_required" || !values.email) {
      return { ok: false, error: error as Exclude<ProfileError, "code_required"> }
    }

    if (await isRateLimited("codigo_correo", [values.email])) {
      return { ok: false, error: "rate_limited" }
    }
    const sent = await sendEmailCode({
      purpose: "perfil",
      email: values.email,
      userId,
      locale: input.locale === "en" ? "en" : "es",
    })
    // "wait": the code sent a moment ago still works.
    if (!sent.ok && sent.error !== "wait") return sent
    return { ok: false, error: "code_required", email: values.email }
  }

  if (!isEmailCode(input.code)) return { ok: false, error: "invalid_code" }
  if (await isRateLimited("verificacion", [values.email])) {
    return { ok: false, error: "rate_limited" }
  }
  const consumed = await consumeEmailCode(
    { db },
    { purpose: "perfil", email: values.email, userId, code: input.code },
  )
  if (!consumed.ok) return consumed

  const before = await readLogin(userId)
  const error = await updateProfile({ db }, userId, values, values.email)
  if (error) return { ok: false, error: error as Exclude<ProfileError, "code_required"> }
  await claimVerifiedEmail({ db }, { userId, email: values.email, name: values.name })
  await noticeIfLoginChanged(userId, before, input.locale)
  return { ok: true }
}
