import { randomInt } from "node:crypto"
import { eq } from "drizzle-orm"
import type { Auth } from "@/lib/auth/create-auth"
import type { db as appDb } from "@/lib/db"
import { session, user } from "@/lib/db/schema"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"

/**
 * Password recovery. No permissions are checked here: the Server Actions in
 * user-actions.ts and actions.ts do it. Not a Server Action on purpose.
 */

type Deps = { auth: Auth; db: Pick<typeof appDb, "select" | "update" | "delete"> }

// Without 0/O, 1/l/I: an administrator reads this out or copies it by hand.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"

/** 16 random characters in groups of four, e.g. "kR7m-Xp2t-9aQw-Hn4c". */
export function generateTemporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")
  return Array.from({ length: 4 }, group).join("-")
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
  const { internalAdapter, password } = await auth.$context
  const hashed = await password.hash(temporaryPassword)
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
