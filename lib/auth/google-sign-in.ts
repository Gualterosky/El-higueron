import { and, eq, gt } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { account, privacyConsent, user } from "@/lib/db/schema"

/**
 * Sign-in with Google (system_architecture.md, section 34). The rules that the
 * hooks of create-auth.ts apply. Not a Server Action on purpose.
 *
 * - Only visitors: the team signs in with password and second step, which
 *   Google would skip.
 * - A new account only from the registration form, after the privacy consent.
 *   The form records the consent and leaves its id in an httpOnly cookie; the
 *   account is created only if that consent exists and is recent.
 * - Better Auth never links Google to an account whose email was not verified
 *   (`requireLocalEmailVerified`, on by default). That account keeps its
 *   password and its owner recovers it with the code by email.
 */

type Deps = { db: Pick<typeof appDb, "select" | "update"> }

/** Better Auth's route for the answer of Google. Hooks only act on it. */
export const OAUTH_CALLBACK_PATH = "/callback/:id"

/** Id of the consent recorded by the registration form. httpOnly, 10 minutes. */
export const GOOGLE_CONSENT_COOKIE = "elh_google_consent"
export const GOOGLE_CONSENT_MAX_AGE = 10 * 60

/** Codes that Better Auth adds to the error page as `?error=`. */
export const GOOGLE_ERRORS = {
  team: "GOOGLE_TEAM_ACCOUNT",
  consent: "GOOGLE_CONSENT_REQUIRED",
  emailNotVerified: "GOOGLE_EMAIL_NOT_VERIFIED",
} as const

export type GoogleCredentials = { clientId: string; clientSecret: string }

/** Both variables or nothing: without them the buttons are not shown. */
export function googleCredentialsFrom(env: Record<string, string | undefined>): GoogleCredentials | null {
  const clientId = env.GOOGLE_LOGIN_CLIENT_ID?.trim()
  const clientSecret = env.GOOGLE_LOGIN_CLIENT_SECRET?.trim()
  return clientId && clientSecret ? { clientId, clientSecret } : null
}

/** For the pages: show the Google buttons only when it is configured. */
export function isGoogleSignInEnabled(): boolean {
  return googleCredentialsFrom(process.env) !== null
}

export function isOAuthCallback(ctx: { path?: string } | null | undefined): boolean {
  return ctx?.path === OAUTH_CALLBACK_PATH
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True when the registration form recorded this consent less than 10 minutes ago
 *  and no account has used it yet (using it moves it to the account). */
export async function hasPendingGoogleConsent(
  { db }: Deps,
  consentId: string | null | undefined,
  now = new Date(),
): Promise<boolean> {
  if (!consentId || !UUID.test(consentId)) return false
  const since = new Date(now.getTime() - GOOGLE_CONSENT_MAX_AGE * 1000)
  const [found] = await db
    .select({ id: privacyConsent.id })
    .from(privacyConsent)
    .where(
      and(
        eq(privacyConsent.subjectType, "registro"),
        eq(privacyConsent.subjectId, consentId),
        gt(privacyConsent.acceptedAt, since),
      ),
    )
    .limit(1)
  return Boolean(found)
}

/** The consent was recorded before the account existed: it now points to it. */
export async function attachGoogleConsent({ db }: Deps, consentId: string, userId: string): Promise<void> {
  await db
    .update(privacyConsent)
    .set({ subjectId: userId })
    .where(and(eq(privacyConsent.subjectType, "registro"), eq(privacyConsent.subjectId, consentId)))
}

export async function findRole({ db }: Deps, userId: string): Promise<string | null> {
  const [found] = await db.select({ role: user.role }).from(user).where(eq(user.id, userId)).limit(1)
  return found?.role ?? null
}

/** Accounts opened with Google have no password until their owner creates one
 *  with the code by email (/recuperar-contrasena). */
export async function hasPassword({ db }: Deps, userId: string): Promise<boolean> {
  const [found] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .limit(1)
  return Boolean(found)
}
