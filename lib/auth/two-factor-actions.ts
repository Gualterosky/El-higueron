"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { MAX_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { homePathForRole } from "@/lib/auth/roles"
import { getNoticeEmail, sendSecurityNotice } from "@/lib/auth/security-notice"
import { getSession, type AppSession } from "@/lib/auth/session"
import {
  confirmSetup,
  disableWithPassword,
  renewBackupCodes,
  startSetup,
  type StartSetupError,
  type TwoFactorSetup,
} from "@/lib/auth/two-factor"
import { canUseTwoFactor, isTwoFactorRequired } from "@/lib/auth/two-factor-policy"
import { db } from "@/lib/db"
import { isRateLimited } from "@/lib/rate-limit/guard"

/**
 * Second sign-in step of one's own account (section 33). The id always comes from the
 * session. Only administrators and staff; administrators cannot turn it off.
 *
 * Not getAuthorizedSession: an administrator without the second step is refused there,
 * and these actions are exactly how they turn it on.
 */

async function getTeamSession(): Promise<AppSession | null> {
  const session = await getSession()
  if (!session || session.user.mustChangePassword) return null
  return canUseTwoFactor(session.user.role) ? session : null
}

const passwordSchema = z.string().min(1).max(MAX_PASSWORD_LENGTH)

/** Password checks count for the team too: a stolen session must not be used to guess it. */
const passwordLimited = (session: AppSession) =>
  isRateLimited("clave", [session.user.email], { includeTeam: true })

// ── Turn it on ───────────────────────────────────────────────────────────────

export type StartTwoFactorResult =
  | { ok: true; setup: TwoFactorSetup }
  | { ok: false; error: StartSetupError | "unauthorized" | "rate_limited" }

/** Step 1: the password. Answers the QR, the key and the backup codes, once. */
export async function startTwoFactorSetup(input: { password: string }): Promise<StartTwoFactorResult> {
  const session = await getTeamSession()
  if (!session) return { ok: false, error: "unauthorized" }
  if (session.user.twoFactorEnabled) return { ok: false, error: "already_enabled" }
  const password = passwordSchema.safeParse(input?.password)
  if (!password.success) return { ok: false, error: "invalid_password" }
  if (await passwordLimited(session)) return { ok: false, error: "rate_limited" }

  try {
    return await startSetup(
      { auth },
      { headers: await headers(), password: password.data, person: session.user },
    )
  } catch (error) {
    console.error("[auth] startTwoFactorSetup failed:", error)
    return { ok: false, error: "failed" }
  }
}

export type ConfirmTwoFactorResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: "invalid_code" | "not_started" | "unauthorized" | "rate_limited" | "failed" }

/** Step 2: the first code of the app. Turns it on and closes the other sessions. */
export async function confirmTwoFactorSetup(input: {
  code: string
  locale?: string
}): Promise<ConfirmTwoFactorResult> {
  const session = await getTeamSession()
  if (!session) return { ok: false, error: "unauthorized" }
  if (await isRateLimited("verificacion", [session.user.email], { includeTeam: true })) {
    return { ok: false, error: "rate_limited" }
  }

  try {
    const result = await confirmSetup(
      { auth, db },
      { headers: await headers(), userId: session.user.id, code: String(input?.code ?? "") },
    )
    if (!result.ok) return result
    sendSecurityNotice(await getNoticeEmail(session.user.id), "two_factor_enabled", input.locale)
    revalidatePath("/", "layout")
    return { ok: true, redirectTo: homePathForRole(session.user.role) }
  } catch (error) {
    console.error("[auth] confirmTwoFactorSetup failed:", error)
    return { ok: false, error: "failed" }
  }
}

// ── Turn it off (staff only) ─────────────────────────────────────────────────

export type DisableTwoFactorResult =
  | { ok: true }
  | { ok: false; error: "invalid_password" | "not_allowed" | "unauthorized" | "rate_limited" | "failed" }

export async function disableMyTwoFactor(input: {
  password: string
  locale?: string
}): Promise<DisableTwoFactorResult> {
  const session = await getTeamSession()
  if (!session) return { ok: false, error: "unauthorized" }
  if (isTwoFactorRequired(session.user.role)) return { ok: false, error: "not_allowed" }
  if (!session.user.twoFactorEnabled) return { ok: true }
  const password = passwordSchema.safeParse(input?.password)
  if (!password.success) return { ok: false, error: "invalid_password" }
  if (await passwordLimited(session)) return { ok: false, error: "rate_limited" }

  try {
    const result = await disableWithPassword({ auth }, { headers: await headers(), password: password.data })
    if (!result.ok) return result
    sendSecurityNotice(await getNoticeEmail(session.user.id), "two_factor_disabled", input.locale)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[auth] disableMyTwoFactor failed:", error)
    return { ok: false, error: "failed" }
  }
}

// ── New backup codes ─────────────────────────────────────────────────────────

export type RenewBackupCodesResult =
  | { ok: true; backupCodes: string[] }
  | { ok: false; error: "invalid_password" | "not_enabled" | "unauthorized" | "rate_limited" | "failed" }

export async function renewMyBackupCodes(input: {
  password: string
  locale?: string
}): Promise<RenewBackupCodesResult> {
  const session = await getTeamSession()
  if (!session) return { ok: false, error: "unauthorized" }
  if (!session.user.twoFactorEnabled) return { ok: false, error: "not_enabled" }
  const password = passwordSchema.safeParse(input?.password)
  if (!password.success) return { ok: false, error: "invalid_password" }
  if (await passwordLimited(session)) return { ok: false, error: "rate_limited" }

  try {
    const result = await renewBackupCodes({ auth }, { headers: await headers(), password: password.data })
    if (!result.ok) return result
    sendSecurityNotice(await getNoticeEmail(session.user.id), "backup_codes_renewed", input.locale)
    revalidatePath("/", "layout")
    return result
  } catch (error) {
    console.error("[auth] renewMyBackupCodes failed:", error)
    return { ok: false, error: "failed" }
  }
}
