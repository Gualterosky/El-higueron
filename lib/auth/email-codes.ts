import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto"
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { contactVerification } from "@/lib/db/schema"
import { EMAIL_CODE_LENGTH } from "@/lib/auth/email-code-format"

/**
 * One-time codes sent by email. Only creates and checks them: who may ask for a
 * code and what happens afterwards is decided in email-verification.ts. Not a
 * Server Action on purpose.
 */

type Deps = { db: Pick<typeof appDb, "select" | "insert" | "update" | "delete"> }

/** A code only works for what it was asked for. */
export type EmailCodePurpose = "registro" | "ingreso" | "perfil" | "recuperar"

type CodeOwner = { purpose: EmailCodePurpose; email: string; userId?: string }

export const CODE_MINUTES = 10
export const MAX_CODE_ATTEMPTS = 5
export const RESEND_SECONDS = 60

/** Only this reaches the database. The id makes every hash different. */
function hashCode(id: string, code: string): string {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set.")
  return createHmac("sha256", secret).update(`email-code:${id}:${code}`).digest("hex")
}

function ownedBy({ purpose, email, userId }: CodeOwner) {
  return and(
    eq(contactVerification.channel, "email"),
    eq(contactVerification.purpose, purpose),
    eq(contactVerification.target, email),
    userId ? eq(contactVerification.userId, userId) : isNull(contactVerification.userId),
  )
}

/** The last code sent. Older ones stop working as soon as a new one exists. */
async function findLastCode({ db }: Deps, owner: CodeOwner) {
  const [row] = await db
    .select({
      id: contactVerification.id,
      tokenHash: contactVerification.tokenHash,
      usedAt: contactVerification.usedAt,
      createdAt: contactVerification.createdAt,
    })
    .from(contactVerification)
    .where(ownedBy(owner))
    .orderBy(desc(contactVerification.createdAt))
    .limit(1)
  return row
}

export type CreateCodeResult =
  | { ok: true; id: string; code: string }
  | { ok: false; error: "wait" }

export async function createEmailCode(
  deps: Deps,
  owner: CodeOwner,
  now = new Date(),
): Promise<CreateCodeResult> {
  const last = await findLastCode(deps, owner)
  if (last && !last.usedAt && now.getTime() - last.createdAt.getTime() < RESEND_SECONDS * 1000) {
    return { ok: false, error: "wait" }
  }

  const id = randomUUID()
  const code = String(randomInt(10 ** EMAIL_CODE_LENGTH)).padStart(EMAIL_CODE_LENGTH, "0")
  await deps.db.insert(contactVerification).values({
    id,
    userId: owner.userId ?? null,
    channel: "email",
    purpose: owner.purpose,
    target: owner.email,
    tokenHash: hashCode(id, code),
    expiresAt: new Date(now.getTime() + CODE_MINUTES * 60 * 1000),
    createdAt: now,
  })
  return { ok: true, id, code }
}

/** When the email could not be sent, so the person can ask for another at once. */
export async function discardEmailCode({ db }: Deps, id: string): Promise<void> {
  await db.delete(contactVerification).where(eq(contactVerification.id, id))
}

export type ConsumeCodeResult =
  | { ok: true; id: string }
  | { ok: false; error: "invalid_code" | "expired_code" }

/** Checks a code and uses it up. Every try counts, also the simultaneous ones. */
export async function consumeEmailCode(
  deps: Deps,
  owner: CodeOwner & { code: string },
  now = new Date(),
): Promise<ConsumeCodeResult> {
  const last = await findLastCode(deps, owner)
  if (!last) return { ok: false, error: "expired_code" }

  const usable = and(
    eq(contactVerification.id, last.id),
    isNull(contactVerification.usedAt),
    gt(contactVerification.expiresAt, now),
  )
  const counted = await deps.db
    .update(contactVerification)
    .set({ attempts: sql`${contactVerification.attempts} + 1` })
    .where(and(usable, lt(contactVerification.attempts, MAX_CODE_ATTEMPTS)))
    .returning({ id: contactVerification.id })
  if (counted.length === 0) return { ok: false, error: "expired_code" }

  const expected = Buffer.from(last.tokenHash)
  const given = Buffer.from(hashCode(last.id, owner.code))
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return { ok: false, error: "invalid_code" }
  }

  const used = await deps.db
    .update(contactVerification)
    .set({ usedAt: now })
    .where(usable)
    .returning({ id: contactVerification.id })
  return used.length > 0 ? { ok: true, id: last.id } : { ok: false, error: "expired_code" }
}

/** Called by the hourly cron: a code is useless after a few minutes. */
export async function deleteOldEmailCodes({ db }: Deps, now = new Date()): Promise<void> {
  const limit = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  await db.delete(contactVerification).where(lt(contactVerification.expiresAt, limit))
}
