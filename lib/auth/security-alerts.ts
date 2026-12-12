import { randomUUID } from "node:crypto"
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { securityAlert, user } from "@/lib/db/schema"

/**
 * Alerts for the administrators (section 39). No `server-only`: lib/auth/create-auth.ts, which
 * tests build with a database in memory, calls recordAccountLocked.
 */

type Db = Pick<typeof appDb, "select" | "insert" | "update" | "delete">

export const ACCOUNT_LOCKED = "account_locked"
/** The same account is reported once per lock, not once per attempt. */
const SAME_ALERT_MINUTES = 15
/** Alerts older than this are deleted by the cron. */
export const ALERT_KEEP_DAYS = 90

/**
 * What was typed in the sign-in form → the account, or null. A name that matches no account is
 * not recorded: anyone can type anything, and the panel must not fill with it.
 */
export async function findAccountByLogin(
  db: Db,
  field: "email" | "phoneNumber",
  typed: string,
): Promise<string | null> {
  const where =
    field === "email"
      ? sql`lower(${user.email}) = ${typed.trim().toLowerCase()}`
      : sql`regexp_replace(coalesce(${user.phoneNumber}, ''), '\\D', '', 'g') = ${typed.replace(/\D/g, "")}`
  const [row] = await db.select({ id: user.id }).from(user).where(where).limit(1)
  return row?.id ?? null
}

/** Leaves one unread alert for an account that reached the limit. Returns whether it is new. */
export async function recordAccountLocked(
  db: Db,
  field: "email" | "phoneNumber",
  typed: string,
  now = new Date(),
): Promise<boolean> {
  const userId = await findAccountByLogin(db, field, typed)
  if (!userId) return false
  const since = new Date(now.getTime() - SAME_ALERT_MINUTES * 60 * 1000)
  const [recent] = await db
    .select({ id: securityAlert.id })
    .from(securityAlert)
    .where(
      and(
        eq(securityAlert.userId, userId),
        eq(securityAlert.kind, ACCOUNT_LOCKED),
        gt(securityAlert.createdAt, since),
      ),
    )
    .limit(1)
  if (recent) return false
  await db.insert(securityAlert).values({ id: randomUUID(), kind: ACCOUNT_LOCKED, userId, createdAt: now })
  return true
}

export type SecurityAlertItem = {
  id: string
  kind: string
  createdAt: Date
  readAt: Date | null
  userName: string
  userEmail: string
  userPhone: string | null
  userRole: string
}

/** Unread first, then the newest. */
export async function listSecurityAlerts(db: Db, limit = 50): Promise<SecurityAlertItem[]> {
  return db
    .select({
      id: securityAlert.id,
      kind: securityAlert.kind,
      createdAt: securityAlert.createdAt,
      readAt: securityAlert.readAt,
      userName: user.name,
      userEmail: user.email,
      userPhone: user.phoneNumber,
      userRole: user.role,
    })
    .from(securityAlert)
    .innerJoin(user, eq(user.id, securityAlert.userId))
    .orderBy(sql`${securityAlert.readAt} IS NOT NULL`, desc(securityAlert.createdAt))
    .limit(limit)
}

export async function countUnreadSecurityAlerts(db: Db): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(securityAlert)
    .where(isNull(securityAlert.readAt))
  return row?.total ?? 0
}

/** One alert, or every unread one when `id` is omitted. */
export async function markSecurityAlertsRead(db: Db, id?: string, now = new Date()): Promise<void> {
  await db
    .update(securityAlert)
    .set({ readAt: now })
    .where(id ? and(eq(securityAlert.id, id), isNull(securityAlert.readAt)) : isNull(securityAlert.readAt))
}

export async function deleteOldSecurityAlerts(db: Db, now = new Date()): Promise<void> {
  const limit = new Date(now.getTime() - ALERT_KEEP_DAYS * 24 * 60 * 60 * 1000)
  await db.delete(securityAlert).where(lt(securityAlert.createdAt, limit))
}
