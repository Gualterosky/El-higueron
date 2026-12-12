"use server"

import { cookies, headers } from "next/headers"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { completePasswordChange } from "@/lib/auth/password-recovery"
import { getNoticeEmail, sendSecurityNotice, sendSecurityNoticeNow } from "@/lib/auth/security-notice"
import { getSession } from "@/lib/auth/session"
import { db } from "@/lib/db"
import { isEmailCode } from "@/lib/auth/email-code-format"
import {
  completeEmailRegistration,
  findUnverifiedAccount,
  isEmailTaken,
  verifyAccountEmail,
} from "@/lib/auth/email-verification"
import { registerPhoneAccount } from "@/lib/auth/phone-verification"
import {
  GOOGLE_CONSENT_COOKIE,
  GOOGLE_CONSENT_MAX_AGE,
  isGoogleSignInEnabled,
} from "@/lib/auth/google-sign-in"
import { isPhoneAccountEmail } from "@/lib/auth/phone-account"
import { sendEmailCode } from "@/lib/auth/send-email-code"
import { homePathForRole } from "@/lib/auth/roles"
import { normalizeContact, normalizeEmail } from "@/lib/contacts/normalize"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"

export type ChangePasswordResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string }

export async function completeForcedPasswordChange(input: {
  currentPassword: string
  newPassword: string
  locale?: string
}): Promise<ChangePasswordResult> {
  const session = await getSession()

  if (!session) {
    return { ok: false, error: "unauthorized" }
  }

  if (!session.user.mustChangePassword) {
    return { ok: true, redirectTo: homePathForRole(session.user.role) }
  }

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
  return { ok: true, redirectTo: homePathForRole(session.user.role) }
}

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  identifier: z.string().trim().min(1).max(200),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
  privacyConsent: z.literal(true),
  locale: z.string().max(10).optional(),
})

export type RegisterInput = {
  name: string
  identifier: string
  password: string
  privacyConsent: boolean
  locale?: string
}

/**
 * Email: the account is created by confirmRegistration, after the code. Phone: it is
 * created here with the phone not verified, and the team verifies it by WhatsApp
 * (system_architecture.md 35); the page signs in and /cuenta shows the code to send.
 */
export type RegisterResult =
  | { ok: true; method: "email" | "phone"; identifier: string }
  | {
      ok: false
      error:
        | "validation"
        | "taken"
        /** Another request is waiting for this phone. */
        | "phone_pending"
        | "rate_limited"
        | "wait"
        | "email_failed"
        | "failed"
    }

function parseRegistration(input: RegisterInput) {
  const parsed = registerSchema.safeParse(input)
  const contact = parsed.success ? normalizeContact(parsed.data.identifier) : null
  if (!parsed.success || !contact) return null
  // The technical emails of the accounts opened with a phone receive nothing.
  if (contact.kind === "email" && isPhoneAccountEmail(contact.value)) return null
  return { ...parsed.data, contact }
}

/** Same email twice, also when two requests arrive at once. */
function isTakenError(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; current instanceof Error && depth < 4; depth += 1) {
    const message = current.message.toLowerCase()
    if (["already exists", "duplicate", "unique"].some((text) => message.includes(text))) return true
    current = current.cause
  }
  return false
}

export async function registerWithEmailOrPhone(input: RegisterInput): Promise<RegisterResult> {
  const data = parseRegistration(input)
  if (!data) return { ok: false, error: "validation" }
  const { name, password, contact } = data

  const scope = contact.kind === "email" ? "codigo_correo" : "codigo_telefono"
  if (await isRateLimited(scope, [contact.value])) return { ok: false, error: "rate_limited" }

  try {
    if (contact.kind === "email") {
      if (await isEmailTaken({ db }, contact.value)) {
        // The same answer as for a new email: this form must not say who has an account.
        // Its owner finds out in their inbox, and no code exists, so confirming fails.
        await sendSecurityNoticeNow(contact.value, "email_in_use", data.locale)
        return { ok: true, method: "email", identifier: contact.value }
      }
      const sent = await sendEmailCode({
        purpose: "registro",
        email: contact.value,
        locale: data.locale,
      })
      if (!sent.ok) return sent
      await consentInsert("registro", sent.id)
      return { ok: true, method: "email", identifier: contact.value }
    }

    // Phone: the account opens now, with the phone waiting for the team. Until it is
    // verified, nothing done with that phone shows in /cuenta.
    const registered = await registerPhoneAccount(
      { auth, db },
      { name, phone: contact.value, password, locale: data.locale },
    )
    if (!registered.ok) return { ok: false, error: registered.error === "pending" ? "phone_pending" : "taken" }
    await consentInsert("registro", registered.userId)
    return { ok: true, method: "phone", identifier: contact.value }
  } catch (error) {
    if (isTakenError(error)) return { ok: false, error: "taken" }
    console.error("[auth] registerWithEmailOrPhone failed:", error)
    return { ok: false, error: "failed" }
  }
}

export type StartGoogleSignUpResult =
  | { ok: true }
  | { ok: false; error: "validation" | "unavailable" | "rate_limited" | "failed" }

/**
 * Registration with Google, before going to Google (section 34). Records the
 * privacy consent and leaves its id in an httpOnly cookie: Better Auth creates the
 * account only if it finds that consent (lib/auth/create-auth.ts, user.create).
 */
export async function startGoogleSignUp(input: {
  privacyConsent: boolean
}): Promise<StartGoogleSignUpResult> {
  if (input?.privacyConsent !== true) return { ok: false, error: "validation" }
  if (!isGoogleSignInEnabled()) return { ok: false, error: "unavailable" }
  if (await isRateLimited("registro")) return { ok: false, error: "rate_limited" }

  try {
    const consentId = crypto.randomUUID()
    await consentInsert("registro", consentId)
    ;(await cookies()).set(GOOGLE_CONSENT_COOKIE, consentId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      // Lax: Google sends the person back with a normal link, and the cookie must go.
      sameSite: "lax",
      path: "/api/auth",
      maxAge: GOOGLE_CONSENT_MAX_AGE,
    })
    return { ok: true }
  } catch (error) {
    console.error("[auth] startGoogleSignUp failed:", error)
    return { ok: false, error: "failed" }
  }
}

export type ConfirmCodeResult =
  | { ok: true }
  | {
      ok: false
      error:
        | "validation"
        | "invalid_code"
        | "expired_code"
        | "taken"
        | "invalid_login"
        | "rate_limited"
        | "failed"
    }

/** Second step of the registration with email. The page signs in afterwards. */
export async function confirmRegistration(
  input: RegisterInput & { code: string },
): Promise<ConfirmCodeResult> {
  const data = parseRegistration(input)
  if (!data || data.contact.kind !== "email" || !isEmailCode(input.code)) {
    return { ok: false, error: "validation" }
  }
  const email = data.contact.value
  if (await isRateLimited("verificacion", [email])) return { ok: false, error: "rate_limited" }

  try {
    const result = await completeEmailRegistration(
      { auth, db },
      { name: data.name, email, password: data.password, code: input.code },
    )
    return result.ok ? { ok: true } : result
  } catch (error) {
    if (isTakenError(error)) return { ok: false, error: "taken" }
    console.error("[auth] confirmRegistration failed:", error)
    return { ok: false, error: "failed" }
  }
}

const signInSchema = z.object({
  email: z.string().max(200),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
})

function parseSignIn(input: { email: string; password: string }) {
  const parsed = signInSchema.safeParse(input)
  const email = parsed.success ? normalizeEmail(parsed.data.email) : null
  return parsed.success && email ? { email, password: parsed.data.password } : null
}

export type SendSignInCodeResult =
  | { ok: true }
  | { ok: false; error: "invalid_login" | "rate_limited" | "wait" | "email_failed" | "failed" }

/** For accounts that never proved their email. Needs the right password. */
export async function sendSignInCode(input: {
  email: string
  password: string
  locale?: string
}): Promise<SendSignInCodeResult> {
  const data = parseSignIn(input)
  if (!data) return { ok: false, error: "invalid_login" }
  // Before checking the password: otherwise this could be used to guess it.
  if (await isRateLimited("codigo_correo", [data.email])) return { ok: false, error: "rate_limited" }

  try {
    const account = await findUnverifiedAccount({ auth }, data)
    if (!account) return { ok: false, error: "invalid_login" }
    const sent = await sendEmailCode({
      purpose: "ingreso",
      email: data.email,
      userId: account.id,
      locale: input.locale === "en" ? "en" : "es",
    })
    return sent.ok ? { ok: true } : sent
  } catch (error) {
    console.error("[auth] sendSignInCode failed:", error)
    return { ok: false, error: "failed" }
  }
}

/** The page signs in afterwards, with the same email and password. */
export async function confirmSignInCode(input: {
  email: string
  password: string
  code: string
}): Promise<ConfirmCodeResult> {
  const data = parseSignIn(input)
  if (!data || !isEmailCode(input.code)) return { ok: false, error: "validation" }
  if (await isRateLimited("verificacion", [data.email])) return { ok: false, error: "rate_limited" }

  try {
    return await verifyAccountEmail({ auth, db }, { ...data, code: input.code })
  } catch (error) {
    console.error("[auth] confirmSignInCode failed:", error)
    return { ok: false, error: "failed" }
  }
}
