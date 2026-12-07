import { isAPIError } from "better-auth/api"
import { and, eq, inArray } from "drizzle-orm"
import { renderSVG } from "uqr"
import type { Auth } from "@/lib/auth/create-auth"
import { isPhoneAccountEmail } from "@/lib/auth/phone-account"
import { buildTotpUri, isTotpCode, manualKeyFromUri } from "@/lib/auth/two-factor-policy"
import type { db as appDb } from "@/lib/db"
import { session, twoFactor, user } from "@/lib/db/schema"

/**
 * Second sign-in step with an authenticator app (system_architecture.md, section 33).
 * No permissions are checked here: lib/auth/two-factor-actions.ts and user-actions.ts do it.
 * Not a Server Action on purpose. The Better Auth endpoints used here are closed over
 * HTTP (DISABLED_AUTH_PATHS) and only work when the server calls them.
 */

type Deps = { auth: Auth; db: Pick<typeof appDb, "select" | "update" | "delete"> }

/** What the person needs to add the account to the app. Shown once. */
export type TwoFactorSetup = {
  /** Data URL of the QR image (SVG). */
  qrImage: string
  /** The same key, to type it by hand. */
  manualKey: string
  backupCodes: string[]
}

export type StartSetupError = "invalid_password" | "already_enabled" | "failed"

/** The name the app shows: the email, or the name when the account only has a phone. */
function accountLabel(person: { name: string; email: string }): string {
  return isPhoneAccountEmail(person.email) ? person.name : person.email
}

/** Error code of a Better Auth answer, or null. */
function errorCode(error: unknown): string | null {
  if (!isAPIError(error)) return null
  const code = (error.body as { code?: unknown } | undefined)?.code
  return typeof code === "string" ? code : null
}

/**
 * Step 1: checks the password and creates the key, still unconfirmed. The second step is
 * not on until `confirmSetup` receives a right code: scanning alone changes nothing.
 */
export async function startSetup(
  { auth }: Pick<Deps, "auth">,
  input: { headers: Headers; password: string; person: { name: string; email: string } },
): Promise<{ ok: true; setup: TwoFactorSetup } | { ok: false; error: StartSetupError }> {
  let result
  try {
    result = await auth.api.enableTwoFactor({
      body: { password: input.password, method: "totp" },
      headers: input.headers,
    })
  } catch (error) {
    const code = errorCode(error)
    if (code === "INVALID_PASSWORD") return { ok: false, error: "invalid_password" }
    if (code === "TOTP_ALREADY_ENABLED") return { ok: false, error: "already_enabled" }
    throw error
  }

  const uri = "totpURI" in result && result.totpURI ? buildTotpUri(result.totpURI, accountLabel(input.person)) : null
  const manualKey = uri ? manualKeyFromUri(uri) : null
  const backupCodes = "backupCodes" in result ? result.backupCodes : undefined
  if (!uri || !manualKey || !backupCodes?.length) return { ok: false, error: "failed" }

  const svg = renderSVG(uri, { ecc: "M", border: 2 })
  return {
    ok: true,
    setup: {
      qrImage: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
      manualKey,
      backupCodes,
    },
  }
}

/**
 * Step 2: a right code turns the second step on. Then the other sessions of the account are
 * closed: whoever had one open has to sign in again, now with the code.
 */
export async function confirmSetup(
  { auth, db }: Deps,
  input: { headers: Headers; userId: string; code: string },
): Promise<{ ok: true } | { ok: false; error: "invalid_code" | "not_started" }> {
  if (!isTotpCode(input.code)) return { ok: false, error: "invalid_code" }

  // Before: Better Auth replaces the current session when it turns the step on, so
  // "the others" are the ones that were open before the code.
  const before = await db.select({ id: session.id }).from(session).where(eq(session.userId, input.userId))

  try {
    await auth.api.verifyTOTP({ body: { code: input.code }, headers: input.headers })
  } catch (error) {
    const code = errorCode(error)
    if (code === "INVALID_CODE") return { ok: false, error: "invalid_code" }
    if (code === "TOTP_NOT_ENABLED") return { ok: false, error: "not_started" }
    throw error
  }

  const enabled = await isTwoFactorEnabled({ db }, input.userId)
  if (!enabled) return { ok: false, error: "not_started" }
  if (before.length > 0) {
    await db.delete(session).where(and(eq(session.userId, input.userId), inArray(session.id, before.map((row) => row.id))))
  }
  return { ok: true }
}

/** Turns it off with the password. Who may do it is decided in two-factor-actions.ts. */
export async function disableWithPassword(
  { auth }: Pick<Deps, "auth">,
  input: { headers: Headers; password: string },
): Promise<{ ok: true } | { ok: false; error: "invalid_password" }> {
  try {
    await auth.api.disableTwoFactor({ body: { password: input.password }, headers: input.headers })
    return { ok: true }
  } catch (error) {
    if (errorCode(error) === "INVALID_PASSWORD") return { ok: false, error: "invalid_password" }
    throw error
  }
}

/** 10 new backup codes; the old ones stop working. */
export async function renewBackupCodes(
  { auth }: Pick<Deps, "auth">,
  input: { headers: Headers; password: string },
): Promise<{ ok: true; backupCodes: string[] } | { ok: false; error: "invalid_password" | "not_enabled" }> {
  try {
    const result = await auth.api.generateBackupCodes({
      body: { password: input.password },
      headers: input.headers,
    })
    return { ok: true, backupCodes: result.backupCodes }
  } catch (error) {
    const code = errorCode(error)
    if (code === "INVALID_PASSWORD") return { ok: false, error: "invalid_password" }
    if (code === "TWO_FACTOR_NOT_ENABLED") return { ok: false, error: "not_enabled" }
    throw error
  }
}

export async function isTwoFactorEnabled({ db }: Pick<Deps, "db">, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ enabled: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)
  return Boolean(row?.enabled)
}

export type TwoFactorStatus = { enabled: boolean; backupCodesLeft: number | null }

/** For "My profile". `backupCodesLeft` is null if they could not be read. */
export async function getTwoFactorStatus(deps: Deps, userId: string): Promise<TwoFactorStatus> {
  const enabled = await isTwoFactorEnabled(deps, userId)
  if (!enabled) return { enabled, backupCodesLeft: null }
  try {
    const result = await deps.auth.api.viewBackupCodes({ body: { userId } })
    return { enabled, backupCodesLeft: result.backupCodes.length }
  } catch (error) {
    console.error("[auth] the backup codes could not be counted:", error)
    return { enabled, backupCodesLeft: null }
  }
}

/**
 * For a person who lost the phone: removes the second step and closes every session. The
 * next sign-in is with the password only. An administrator has to turn it on again before
 * using the panel. The key goes first: if it stayed while the mark is off, turning the step
 * on again would answer "already on". If a later write fails, running this again finishes.
 */
export async function removeTwoFactor({ db }: Pick<Deps, "db">, userId: string): Promise<void> {
  await db.delete(twoFactor).where(eq(twoFactor.userId, userId))
  await db.update(user).set({ twoFactorEnabled: false, updatedAt: new Date() }).where(eq(user.id, userId))
  await db.delete(session).where(eq(session.userId, userId))
}
