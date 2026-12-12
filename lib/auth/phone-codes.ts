import { randomInt, randomUUID } from "node:crypto"
import { and, count, desc, eq, gt, inArray, isNull, lt, ne, or } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { phoneVerification, user } from "@/lib/db/schema"
import { PHONE_CODE_ALPHABET, PHONE_CODE_LENGTH } from "@/lib/auth/phone-code-format"

/**
 * Phone requests that the team checks by hand (system_architecture.md 35). Only reads
 * and writes the rows: what a verified phone allows is in phone-verification.ts.
 * Not a Server Action on purpose: no permissions are checked here.
 */

type Deps = { db: Pick<typeof appDb, "select" | "insert" | "update" | "delete"> }

/**
 * - registro: the account was opened with this phone.
 * - cuenta: an account proves the phone it already has (rejected before, or from before 2026-12-08).
 * - perfil: a new phone typed in "My profile". It is saved only when verified.
 * - recuperar: "I forgot my password". The person sets it with the code afterwards.
 */
export type PhoneRequestPurpose = "registro" | "cuenta" | "perfil" | "recuperar"
export type PhoneRequestStatus = "pending" | "verified" | "rejected" | "reverted"
export type PhoneRejectReason = "code_mismatch" | "other_number" | "no_message" | "other"

export const PHONE_REJECT_REASONS: readonly PhoneRejectReason[] = [
  "code_mismatch",
  "other_number",
  "no_message",
  "other",
]

/** After the team verifies a recovery, the person has this long to set the password. */
export const RECOVERY_WINDOW_HOURS = 48

export type PhoneRequestRow = typeof phoneVerification.$inferSelect

export function generatePhoneCode(): string {
  let code = ""
  for (let i = 0; i < PHONE_CODE_LENGTH; i += 1) {
    code += PHONE_CODE_ALPHABET[randomInt(PHONE_CODE_ALPHABET.length)]
  }
  return code
}

/** Postgres refused it: another request is already waiting for this phone. */
function isPendingClash(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; current && depth < 4; depth += 1) {
    const { code, constraint, message } = current as { code?: string; constraint?: string; message?: string }
    if (code === "23505" || constraint === "phone_verification_pending_idx") return true
    if (typeof message === "string" && message.includes("phone_verification_pending_idx")) return true
    current = (current as { cause?: unknown }).cause
  }
  return false
}

export type CreatePhoneRequestResult =
  | { ok: true; id: string; code: string }
  /** Another request is waiting for this phone. */
  | { ok: false; error: "pending" }

export async function createPhoneRequest(
  { db }: Deps,
  input: { purpose: PhoneRequestPurpose; phone: string; userId: string | null; locale?: string },
  now = new Date(),
): Promise<CreatePhoneRequestResult> {
  const id = randomUUID()
  const code = generatePhoneCode()
  try {
    await db.insert(phoneVerification).values({
      id,
      userId: input.userId,
      purpose: input.purpose,
      phone: input.phone,
      code,
      locale: input.locale === "en" ? "en" : "es",
      createdAt: now,
    })
  } catch (error) {
    if (isPendingClash(error)) return { ok: false, error: "pending" }
    throw error
  }
  return { ok: true, id, code }
}

export async function hasPendingRequestForPhone({ db }: Deps, phone: string): Promise<boolean> {
  const [row] = await db
    .select({ id: phoneVerification.id })
    .from(phoneVerification)
    .where(and(eq(phoneVerification.phone, phone), eq(phoneVerification.status, "pending")))
    .limit(1)
  return Boolean(row)
}

const ACCOUNT_PURPOSES: PhoneRequestPurpose[] = ["registro", "cuenta", "perfil"]

/** The latest request of an account about its own phone (not recoveries). */
export async function findLatestAccountRequest({ db }: Deps, userId: string): Promise<PhoneRequestRow | null> {
  const [row] = await db
    .select()
    .from(phoneVerification)
    .where(and(eq(phoneVerification.userId, userId), inArray(phoneVerification.purpose, ACCOUNT_PURPOSES)))
    .orderBy(desc(phoneVerification.createdAt))
    .limit(1)
  return row ?? null
}

export async function findPhoneRequest({ db }: Deps, id: string): Promise<PhoneRequestRow | null> {
  const [row] = await db.select().from(phoneVerification).where(eq(phoneVerification.id, id)).limit(1)
  return row ?? null
}

/** pending → verified or rejected. False if somebody else already decided. */
export async function closePhoneRequest(
  { db }: Deps,
  id: string,
  decision:
    | { status: "verified"; reviewerId: string; previousPhone?: string | null; previousPhoneVerified?: boolean | null }
    | { status: "rejected"; reviewerId: string | null; reason: PhoneRejectReason; note: string | null },
  now = new Date(),
): Promise<boolean> {
  const rows = await db
    .update(phoneVerification)
    .set(
      decision.status === "verified"
        ? {
            status: "verified",
            reviewedBy: decision.reviewerId,
            reviewedAt: now,
            previousPhone: decision.previousPhone ?? null,
            previousPhoneVerified: decision.previousPhoneVerified ?? null,
          }
        : {
            status: "rejected",
            reviewedBy: decision.reviewerId,
            reviewedAt: now,
            rejectReason: decision.reason,
            note: decision.note,
          },
    )
    .where(and(eq(phoneVerification.id, id), eq(phoneVerification.status, "pending")))
    .returning({ id: phoneVerification.id })
  return rows.length > 0
}

/** A request nobody answers in this many days is closed by the cron (no reviewer). */
export const PENDING_REQUEST_DAYS = 7

/**
 * Closes (as rejected, "no message", note "expired", no reviewer) the pending requests older than
 * PENDING_REQUEST_DAYS and returns them, so the caller can release the phones nobody proved.
 * Without it a stranger's number could stay attached to an account for ever.
 */
export async function expirePendingPhoneRequests(
  { db }: Deps,
  now = new Date(),
): Promise<PhoneRequestRow[]> {
  const limit = new Date(now.getTime() - PENDING_REQUEST_DAYS * 24 * 60 * 60 * 1000)
  const old = await db
    .select()
    .from(phoneVerification)
    .where(and(eq(phoneVerification.status, "pending"), lt(phoneVerification.createdAt, limit)))
    .limit(100)
  const closed: PhoneRequestRow[] = []
  for (const row of old) {
    const done = await closePhoneRequest(
      { db },
      row.id,
      { status: "rejected", reviewerId: null, reason: "no_message", note: "expired" },
      now,
    )
    if (done) closed.push(row)
  }
  return closed
}

/** verified → reverted ("it was not me"). False if it was not verified anymore. */
export async function markPhoneRequestReverted(
  { db }: Deps,
  id: string,
  input: { reviewerId: string; reason: string },
  now = new Date(),
): Promise<boolean> {
  const rows = await db
    .update(phoneVerification)
    .set({ status: "reverted", revertedBy: input.reviewerId, revertedAt: now, revertReason: input.reason })
    .where(and(eq(phoneVerification.id, id), eq(phoneVerification.status, "verified")))
    .returning({ id: phoneVerification.id })
  return rows.length > 0
}

/**
 * Spends a verified recovery once: right phone and code, verified less than
 * RECOVERY_WINDOW_HOURS ago, password not set yet. Returns the row, or null.
 */
export async function spendVerifiedRecovery(
  { db }: Deps,
  input: { phone: string; code: string },
  now = new Date(),
): Promise<PhoneRequestRow | null> {
  const since = new Date(now.getTime() - RECOVERY_WINDOW_HOURS * 60 * 60 * 1000)
  const [row] = await db
    .update(phoneVerification)
    .set({ passwordChangedAt: now })
    .where(
      and(
        eq(phoneVerification.purpose, "recuperar"),
        eq(phoneVerification.phone, input.phone),
        eq(phoneVerification.code, input.code),
        eq(phoneVerification.status, "verified"),
        isNull(phoneVerification.passwordChangedAt),
        gt(phoneVerification.reviewedAt, since),
      ),
    )
    .returning()
  return row?.userId ? row : null
}

// ── Review panel ─────────────────────────────────────────────────────────────

export type PhoneRequestListItem = Pick<
  PhoneRequestRow,
  | "id"
  | "userId"
  | "purpose"
  | "phone"
  | "code"
  | "locale"
  | "status"
  | "previousPhone"
  | "reviewedAt"
  | "rejectReason"
  | "note"
  | "revertedAt"
  | "revertReason"
  | "passwordChangedAt"
  | "createdAt"
> & {
  /** null: no account (a recovery of an unknown phone) or the account was deleted. */
  userName: string | null
  reviewerName: string | null
}

/** Pending first (oldest first), then the latest decisions. */
export async function listPhoneRequests(
  { db }: Deps,
  { historyLimit = 100 }: { historyLimit?: number } = {},
): Promise<{ pending: PhoneRequestListItem[]; history: PhoneRequestListItem[] }> {
  const reviewer = db
    .select({ id: user.id, name: user.name })
    .from(user)
    .as("reviewer")
  const columns = {
    id: phoneVerification.id,
    userId: phoneVerification.userId,
    purpose: phoneVerification.purpose,
    phone: phoneVerification.phone,
    code: phoneVerification.code,
    locale: phoneVerification.locale,
    status: phoneVerification.status,
    previousPhone: phoneVerification.previousPhone,
    reviewedAt: phoneVerification.reviewedAt,
    rejectReason: phoneVerification.rejectReason,
    note: phoneVerification.note,
    revertedAt: phoneVerification.revertedAt,
    revertReason: phoneVerification.revertReason,
    passwordChangedAt: phoneVerification.passwordChangedAt,
    createdAt: phoneVerification.createdAt,
    userName: user.name,
    reviewerName: reviewer.name,
  }
  const base = () =>
    db
      .select(columns)
      .from(phoneVerification)
      .leftJoin(user, eq(user.id, phoneVerification.userId))
      .leftJoin(
        reviewer,
        or(
          and(eq(phoneVerification.status, "reverted"), eq(reviewer.id, phoneVerification.revertedBy)),
          and(ne(phoneVerification.status, "reverted"), eq(reviewer.id, phoneVerification.reviewedBy)),
        ),
      )

  const [pending, history] = await Promise.all([
    base().where(eq(phoneVerification.status, "pending")).orderBy(phoneVerification.createdAt),
    base()
      .where(ne(phoneVerification.status, "pending"))
      .orderBy(desc(phoneVerification.reviewedAt), desc(phoneVerification.createdAt))
      .limit(historyLimit),
  ])
  return { pending, history }
}

export async function countPendingPhoneRequests({ db }: Deps): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(phoneVerification)
    .where(eq(phoneVerification.status, "pending"))
  return row?.total ?? 0
}
