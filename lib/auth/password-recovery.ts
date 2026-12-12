import { randomInt } from "node:crypto"
import { and, eq, isNull, ne, or } from "drizzle-orm"
import type { Auth } from "@/lib/auth/create-auth"
import type { db as appDb } from "@/lib/db"
import { contact, session, user } from "@/lib/db/schema"
import { consumeEmailCode } from "@/lib/auth/email-codes"
import { isPhoneAccountEmail } from "@/lib/auth/phone-account"
import { claimVerifiedEmail } from "@/lib/contacts/claim"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"

/**
 * Password recovery. No permissions are checked here: the Server Actions in
 * user-actions.ts and actions.ts do it. Not a Server Action on purpose.
 */

type Deps = { auth: Auth; db: Pick<typeof appDb, "select" | "insert" | "update" | "delete"> }

// Without 0/O, 1/l/I: an administrator reads this out or copies it by hand.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"

/** 16 random characters in groups of four, e.g. "kR7m-Xp2t-9aQw-Hn4c". */
export function generateTemporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")
  return Array.from({ length: 4 }, group).join("-")
}

/** Saves a password without asking for the old one. Check who asks before calling it. */
export async function setPassword(
  { auth }: Pick<Deps, "auth">,
  userId: string,
  newPassword: string,
): Promise<void> {
  const { password } = await auth.$context
  await setPasswordHash({ auth }, userId, await password.hash(newPassword))
}

/** Same, with a password that was hashed earlier (a phone registration waiting for WhatsApp). */
export async function setPasswordHash(
  { auth }: Pick<Deps, "auth">,
  userId: string,
  hashed: string,
): Promise<void> {
  const { internalAdapter } = await auth.$context
  const accounts = await internalAdapter.findAccounts(userId)
  if (accounts.some((item) => item.providerId === "credential")) {
    await internalAdapter.updatePassword(userId, hashed)
  } else {
    await internalAdapter.createAccount({
      userId,
      providerId: "credential",
      accountId: userId,
      password: hashed,
    })
  }
}

export type PasswordCheck = "ok" | "invalid" | "no_password"

/**
 * Checks the password of an account without opening a session. "no_password": the account
 * has none (it was opened with Google). Check who asks before calling it.
 */
export async function checkAccountPassword(
  { auth }: Pick<Deps, "auth">,
  userId: string,
  candidate: unknown,
): Promise<PasswordCheck> {
  const { internalAdapter, password } = await auth.$context
  const accounts = await internalAdapter.findAccounts(userId)
  const hash = accounts.find((item) => item.providerId === "credential")?.password
  if (!hash) return "no_password"
  if (typeof candidate !== "string" || candidate.length === 0 || candidate.length > MAX_PASSWORD_LENGTH) return "invalid"
  return (await password.verify({ hash, password: candidate })) ? "ok" : "invalid"
}

/** For an account that goes to the real owner of its email: what came from another
 *  email or phone does not go with it. */
export async function dropOtherContacts(
  { db }: Pick<Deps, "db">,
  userId: string,
  email: string,
): Promise<void> {
  await db
    .update(contact)
    .set({ userId: null, updatedAt: new Date() })
    .where(and(eq(contact.userId, userId), or(isNull(contact.email), ne(contact.email, email))))
}

export type ResetPasswordResult =
  | { ok: true; temporaryPassword: string }
  | { ok: false; error: "reset_failed" }

/**
 * Gives the account a new random password, asks to change it at the next sign-in
 * and closes every open session. Administrators cannot be reset from the panel.
 */
export async function resetPasswordToTemporary(
  { auth, db }: Deps,
  userId: string,
): Promise<ResetPasswordResult> {
  const [target] = await db.select({ role: user.role }).from(user).where(eq(user.id, userId)).limit(1)
  if (!target || target.role === "administrador") return { ok: false, error: "reset_failed" }

  // First the mark: if a later step fails, the account is never left open with a
  // temporary password that nobody has to change.
  await db.update(user).set({ mustChangePassword: true, updatedAt: new Date() }).where(eq(user.id, userId))

  const temporaryPassword = generateTemporaryPassword()
  await setPassword({ auth }, userId, temporaryPassword)
  await db.delete(session).where(eq(session.userId, userId))
  return { ok: true, temporaryPassword }
}

export type PasswordChangeError = "too_short" | "too_long" | "same_password" | "invalid_current"

/** Checks the new password before asking Better Auth to change it. */
export function validateNewPassword(input: {
  currentPassword: unknown
  newPassword: unknown
}): PasswordChangeError | null {
  const { currentPassword, newPassword } = input
  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    newPassword.length < MIN_PASSWORD_LENGTH
  ) {
    return "too_short"
  }
  if (newPassword.length > MAX_PASSWORD_LENGTH) return "too_long"
  if (newPassword === currentPassword) return "same_password"
  return null
}

/** Changes the temporary password, closes the other sessions and clears the mark. */
export async function completePasswordChange(
  { auth, db }: Deps,
  input: { userId: string; currentPassword: string; newPassword: string; headers: Headers },
): Promise<PasswordChangeError | null> {
  const invalid = validateNewPassword(input)
  if (invalid) return invalid

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        revokeOtherSessions: true,
      },
      headers: input.headers,
    })
  } catch {
    return "invalid_current"
  }

  await db
    .update(user)
    .set({ mustChangePassword: false, updatedAt: new Date() })
    .where(eq(user.id, input.userId))
  return null
}

// ── "I forgot my password" ───────────────────────────────────────────────────

/**
 * The account that can recover its password with a code sent to that email.
 * Not for blocked accounts, nor for accounts opened with a phone: their email is
 * technical, or somebody typed it without proving it.
 */
export async function findRecoverableAccount(
  { db }: Pick<Deps, "db">,
  email: string,
): Promise<{ id: string; name: string; emailVerified: boolean } | null> {
  if (isPhoneAccountEmail(email)) return null
  const [found] = await db
    .select({
      id: user.id,
      name: user.name,
      banned: user.banned,
      emailVerified: user.emailVerified,
      phone: user.phoneNumber,
    })
    .from(user)
    .where(eq(user.email, email))
    .limit(1)
  if (!found || found.banned || (!found.emailVerified && found.phone)) return null
  return { id: found.id, name: found.name, emailVerified: found.emailVerified }
}

export type RecoverPasswordResult =
  | { ok: true; userId: string }
  /** One answer for "wrong", "expired" and "no account": it must not tell them apart. */
  | { ok: false; error: "invalid_code" }

export async function recoverPassword(
  deps: Deps,
  input: { email: string; code: string; newPassword: string },
): Promise<RecoverPasswordResult> {
  const { db } = deps
  const { email, code, newPassword } = input
  const account = await findRecoverableAccount(deps, email)
  if (!account) return { ok: false, error: "invalid_code" }

  const consumed = await consumeEmailCode(deps, {
    purpose: "recuperar",
    email,
    userId: account.id,
    code,
  })
  if (!consumed.ok) return { ok: false, error: "invalid_code" }

  // The email in the condition: it may have changed while the code was on its way.
  const proved = await db
    .update(user)
    .set({ emailVerified: true, updatedAt: new Date() })
    .where(and(eq(user.id, account.id), eq(user.email, email)))
    .returning({ id: user.id })
  if (proved.length === 0) return { ok: false, error: "invalid_code" }

  if (!account.emailVerified) await dropOtherContacts(deps, account.id, email)
  await setPassword(deps, account.id, newPassword)
  await db.delete(session).where(eq(session.userId, account.id))
  await db.update(user).set({ mustChangePassword: false }).where(eq(user.id, account.id))
  await claimVerifiedEmail(deps, { userId: account.id, email, name: account.name })
  return { ok: true, userId: account.id }
}
