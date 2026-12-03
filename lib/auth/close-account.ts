import { and, eq, gt, isNull, lte, sql } from "drizzle-orm"
import type { Auth } from "@/lib/auth/create-auth"
import { isPhoneAccountEmail } from "@/lib/auth/phone-account"
import type { db as appDb } from "@/lib/db"
import { accountClosure, contactVerification, session, user } from "@/lib/db/schema"

/**
 * Closing an account, in two steps:
 * 1. It is blocked for CLOSURE_DAYS: no sessions, nothing deleted yet. Signing in
 *    again before that day cancels the closing.
 * 2. After that day the hourly cron deletes it for good, with its posts, replies
 *    and the bookings that are not confirmed. Confirmed bookings of past visits stay.
 *    The rules live in delete_closed_account (migration 0032).
 * It cannot be closed while there is an active booking.
 * Not a Server Action on purpose: security-actions.ts checks the session.
 */

export const CLOSURE_DAYS = 30

type Db = Pick<typeof appDb, "select" | "insert" | "update" | "delete" | "execute">
type Deps = { auth: Auth; db: Db }

export type CloseAccountError = "invalid_password" | "not_allowed" | "active_booking"
export type CloseAccountResult = { ok: true; deleteAt: Date } | { ok: false; error: CloseAccountError }

/** A pending or confirmed booking whose stay is not over. */
export async function hasActiveBooking({ db }: { db: Pick<Db, "execute"> }, userId: string): Promise<boolean> {
  const { rows } = await db.execute(sql`select account_has_active_booking(${userId}) as active`)
  return (rows[0] as { active?: boolean } | undefined)?.active !== false
}

// ── 1. Blocked ───────────────────────────────────────────────────────────────

export async function closeAccount(
  { auth, db }: Deps,
  input: { userId: string; password: string; locale: string; now?: Date },
): Promise<CloseAccountResult> {
  const { userId, locale, now = new Date() } = input
  const [found] = await db.select({ role: user.role }).from(user).where(eq(user.id, userId)).limit(1)
  // The team manages the site: an administrator closes those accounts in /admin/usuarios.
  if (found?.role !== "visitante") return { ok: false, error: "not_allowed" }

  const { internalAdapter, password } = await auth.$context
  const accounts = await internalAdapter.findAccounts(userId)
  const hash = accounts.find((item) => item.providerId === "credential")?.password
  if (!hash || !(await password.verify({ hash, password: input.password }))) {
    return { ok: false, error: "invalid_password" }
  }

  if (await hasActiveBooking({ db }, userId)) return { ok: false, error: "active_booking" }

  const deleteAt = new Date(now.getTime() + CLOSURE_DAYS * 24 * 60 * 60 * 1000)
  const values = { requestedAt: now, deleteAt, cancelledAt: null, locale }
  await db
    .insert(accountClosure)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: accountClosure.userId, set: values })
  await db.delete(session).where(eq(session.userId, userId))
  await db.delete(contactVerification).where(eq(contactVerification.userId, userId))
  return { ok: true, deleteAt }
}

/** True when the 30 days passed and the cron has not deleted the account yet. */
export async function isClosureExpired({ db }: { db: Db }, userId: string, now = new Date()): Promise<boolean> {
  const [row] = await db
    .select({ userId: accountClosure.userId })
    .from(accountClosure)
    .where(
      and(
        eq(accountClosure.userId, userId),
        isNull(accountClosure.cancelledAt),
        lte(accountClosure.deleteAt, now),
      ),
    )
    .limit(1)
  return Boolean(row)
}

/** Cancels the closing. Returns null when the account was not being closed. */
export async function reopenAccount(
  { db }: { db: Db },
  userId: string,
  now = new Date(),
): Promise<{ locale: string } | null> {
  const [row] = await db
    .update(accountClosure)
    .set({ cancelledAt: now })
    .where(and(eq(accountClosure.userId, userId), isNull(accountClosure.cancelledAt)))
    .returning({ locale: accountClosure.locale })
  return row ?? null
}

/** For the notice in /cuenta: the account was recovered in the last day. */
export async function wasReopenedRecently({ db }: { db: Db }, userId: string, now = new Date()): Promise<boolean> {
  const [row] = await db
    .select({ userId: accountClosure.userId })
    .from(accountClosure)
    .where(
      and(
        eq(accountClosure.userId, userId),
        gt(accountClosure.cancelledAt, new Date(now.getTime() - 24 * 60 * 60 * 1000)),
      ),
    )
    .limit(1)
  return Boolean(row)
}

/** Date when each account that is being closed will be deleted. */
export async function listClosingAccounts({ db }: { db: Db }): Promise<Map<string, Date>> {
  const rows = await db
    .select({ userId: accountClosure.userId, deleteAt: accountClosure.deleteAt })
    .from(accountClosure)
    .where(isNull(accountClosure.cancelledAt))
  return new Map(rows.map((row) => [row.userId, row.deleteAt]))
}

// ── 2. Deleted ───────────────────────────────────────────────────────────────

/**
 * Deletes the accounts whose 30 days are over. Called by the hourly cron. Returns
 * where to send the last notice of each one (null without a proved email).
 */
export async function deleteClosedAccounts(
  { db }: { db: Db },
  now = new Date(),
  limit = 20,
): Promise<{ email: string | null; locale: string }[]> {
  const rows = await db
    .select({
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
      locale: accountClosure.locale,
    })
    .from(accountClosure)
    .innerJoin(user, eq(user.id, accountClosure.userId))
    .where(
      and(
        isNull(accountClosure.cancelledAt),
        lte(accountClosure.deleteAt, now),
        eq(user.role, "visitante"),
        // Booked again without the account: it waits until that stay is over.
        sql`not account_has_active_booking(${accountClosure.userId})`,
      ),
    )
    .limit(limit)

  const deleted: { email: string | null; locale: string }[] = []
  for (const row of rows) {
    try {
      const result = await db.execute(
        sql`select delete_closed_account(${row.id}, ${now.toISOString()}::timestamp) as deleted`,
      )
      if (!(result.rows[0] as { deleted?: boolean } | undefined)?.deleted) continue
      const hasEmail = row.emailVerified && !isPhoneAccountEmail(row.email)
      deleted.push({ email: hasEmail ? row.email : null, locale: row.locale })
    } catch (error) {
      // One broken account must not stop the rest.
      console.error("[auth] a closed account could not be deleted:", row.id, error)
    }
  }
  return deleted
}
