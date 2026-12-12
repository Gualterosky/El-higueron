import { and, eq, isNull, ne, or } from "drizzle-orm"
import type { Auth } from "@/lib/auth/create-auth"
import { createVisitorAccount } from "@/lib/auth/email-verification"
import { setPassword } from "@/lib/auth/password-recovery"
import { isPhoneAccountEmail, phoneAccountEmail } from "@/lib/auth/phone-account"
import {
  createPhoneRequest,
  findLatestAccountRequest,
  hasPendingRequestForPhone,
  spendVerifiedRecovery,
  type CreatePhoneRequestResult,
  type PhoneRequestRow,
} from "@/lib/auth/phone-codes"
import { claimVerifiedPhone } from "@/lib/contacts/claim"
import type { db as appDb } from "@/lib/db"
import { contact, session, user } from "@/lib/db/schema"

/**
 * What a phone verified by the team allows, and how it is undone
 * (system_architecture.md 35). Called by the Server Actions of phone-actions.ts and
 * phone-review-actions.ts. Not a Server Action on purpose: no permissions are checked here.
 */

type Deps = { auth: Auth; db: Pick<typeof appDb, "select" | "insert" | "update" | "delete"> }
type DbDeps = Pick<Deps, "db">

type Holder = {
  id: string
  role: string
  email: string
  emailVerified: boolean
  phoneVerified: boolean
}

/** The account that has this phone now, if any. */
export async function findPhoneHolder({ db }: DbDeps, phone: string): Promise<Holder | null> {
  const [row] = await db
    .select({
      id: user.id,
      role: user.role,
      email: user.email,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneNumberVerified,
    })
    .from(user)
    .where(eq(user.phoneNumber, phone))
    .limit(1)
  return row ?? null
}

/**
 * A phone typed by someone who never proved it goes to whoever proves it. Accounts
 * of the team are never touched: an administrator fixes them.
 */
export function isPhoneFree(holder: Holder | null, exceptUserId?: string): boolean {
  if (!holder || holder.id === exceptUserId) return true
  return holder.role === "visitante" && !holder.phoneVerified
}

const digits = (phone: string) => phone.replace(/\D/g, "")

/** What came from this phone is not the account's anymore, and must be proved again. */
async function unlinkPhoneContacts({ db }: DbDeps, userId: string, phone: string) {
  await db
    .update(contact)
    .set({ userId: null, phoneVerified: false, updatedAt: new Date() })
    .where(and(eq(contact.userId, userId), eq(contact.phone, phone)))
}

/** Only what came from this phone stays with an account that changes owner. */
async function dropContactsExceptPhone({ db }: DbDeps, userId: string, phone: string) {
  await db
    .update(contact)
    .set({ userId: null, updatedAt: new Date() })
    .where(and(eq(contact.userId, userId), or(isNull(contact.phone), ne(contact.phone, phone))))
}

/**
 * The account loses this phone. Its technical email was the one of the phone: it changes,
 * so the phone can open another account. `closeSessions`: always when undoing ("it was
 * not me"); otherwise only when nobody can sign in to it anymore.
 */
async function removePhone({ db }: DbDeps, holder: Holder, phone: string, closeSessions: boolean) {
  const technical = isPhoneAccountEmail(holder.email)
  await db
    .update(user)
    .set({
      phoneNumber: null,
      phoneNumberVerified: false,
      ...(technical ? { email: phoneAccountEmail(`released-${holder.id}`) } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(user.id, holder.id), eq(user.phoneNumber, phone)))
  if (closeSessions || technical || !holder.emailVerified) {
    await db.delete(session).where(eq(session.userId, holder.id))
  }
  await unlinkPhoneContacts({ db }, holder.id, phone)
}

/**
 * The team rejected the request of an account to prove its phone and says the message did
 * not come from the owner of that number (or never arrived): the phone goes back to nobody,
 * so its real owner can register it. Without this, whoever registers a phone first keeps
 * it until the team sorts it out by hand. Only for an account of a visitor that never
 * proved it: the team and verified phones are not touched.
 */
export async function releaseUnprovedPhone(deps: Deps, row: PhoneRequestRow): Promise<boolean> {
  if (!row.userId || (row.purpose !== "registro" && row.purpose !== "cuenta")) return false
  const holder = await findPhoneHolder(deps, row.phone)
  if (!holder || holder.id !== row.userId || holder.role !== "visitante" || holder.phoneVerified) return false
  await removePhone(deps, holder, row.phone, true)
  return true
}

// ── Asking ───────────────────────────────────────────────────────────────────

export type RegisterPhoneResult =
  | { ok: true; userId: string }
  /** taken: an account has this phone. pending: another request waits for it. */
  | { ok: false; error: "taken" | "pending" }

/**
 * Registration with a phone: the account is opened now, with the phone not verified, so
 * the person can sign in and see "We are verifying your number". Until the team verifies
 * it, nothing done with that phone shows in /cuenta (lib/cuenta/activity.ts).
 */
export async function registerPhoneAccount(
  deps: Deps,
  input: { name: string; phone: string; password: string; locale?: string },
): Promise<RegisterPhoneResult> {
  const { auth, db } = deps
  if (await hasPendingRequestForPhone(deps, input.phone)) return { ok: false, error: "pending" }
  // Also an account that never proved it: its owner signs in, or the team sorts it out.
  if (await findPhoneHolder(deps, input.phone)) return { ok: false, error: "taken" }

  const userId = await createVisitorAccount(auth, {
    name: input.name,
    email: phoneAccountEmail(digits(input.phone)),
    password: input.password,
    emailVerified: false,
  })
  await db
    .update(user)
    .set({ phoneNumber: input.phone, phoneNumberVerified: false, updatedAt: new Date() })
    .where(eq(user.id, userId))

  // If someone else asked for this phone in the same instant, the account stays without a
  // request, and its owner can ask again from "My account".
  await createPhoneRequest(deps, { purpose: "registro", phone: input.phone, userId, locale: input.locale })
  return { ok: true, userId }
}

export type AccountRequestResult =
  | CreatePhoneRequestResult
  | { ok: false; error: "validation" | "already_verified" | "own_pending" }

/** An account proves the phone it already has: rejected before, or from before 2026-12-08. */
export async function requestAccountPhone(
  deps: DbDeps,
  input: { userId: string; locale?: string },
): Promise<AccountRequestResult> {
  const { db } = deps
  const [account] = await db
    .select({ phone: user.phoneNumber, verified: user.phoneNumberVerified })
    .from(user)
    .where(eq(user.id, input.userId))
    .limit(1)
  if (!account?.phone) return { ok: false, error: "validation" }
  if (account.verified) return { ok: false, error: "already_verified" }
  const latest = await findLatestAccountRequest(deps, input.userId)
  if (latest?.status === "pending") return { ok: false, error: "own_pending" }
  return createPhoneRequest(deps, { purpose: "cuenta", phone: account.phone, userId: input.userId, locale: input.locale })
}

export type ProfileRequestResult =
  | CreatePhoneRequestResult
  | { ok: false; error: "taken" | "own_pending" }

/** A new phone in "My profile": the account keeps the old one until the team verifies it. */
export async function requestProfilePhone(
  deps: DbDeps,
  input: { userId: string; phone: string; locale?: string },
): Promise<ProfileRequestResult> {
  if (!isPhoneFree(await findPhoneHolder(deps, input.phone), input.userId)) return { ok: false, error: "taken" }
  const latest = await findLatestAccountRequest(deps, input.userId)
  if (latest?.status === "pending") return { ok: false, error: "own_pending" }
  return createPhoneRequest(deps, { purpose: "perfil", phone: input.phone, userId: input.userId, locale: input.locale })
}

// ── The team verifies ────────────────────────────────────────────────────────

export type ApplyVerifiedResult =
  | {
      ok: true
      userId: string
      /** "perfil": what the account had, for "Revert". */
      previousPhone?: string | null
      previousPhoneVerified?: boolean
    }
  /**
   * gone: the account or its phone changed since the request. taken: another account
   * verified this phone. no_account: a recovery of a phone without an account.
   */
  | { ok: false; error: "gone" | "taken" | "no_account" }

export async function applyVerifiedRequest(deps: Deps, row: PhoneRequestRow): Promise<ApplyVerifiedResult> {
  if (!row.userId) return { ok: false, error: "no_account" }
  switch (row.purpose) {
    case "registro":
    case "cuenta":
      return verifyAccountPhone(deps, row.userId, row.phone)
    case "perfil":
      return changeProfilePhone(deps, row.userId, row.phone)
    case "recuperar":
      return approveRecovery(deps, row.userId, row.phone)
    default:
      return { ok: false, error: "gone" }
  }
}

async function verifyAccountPhone(deps: Deps, userId: string, phone: string): Promise<ApplyVerifiedResult> {
  // The phone in the condition: it may have changed while the request waited.
  const [updated] = await deps.db
    .update(user)
    .set({ phoneNumberVerified: true, updatedAt: new Date() })
    .where(and(eq(user.id, userId), eq(user.phoneNumber, phone)))
    .returning({ id: user.id, name: user.name })
  if (!updated) return { ok: false, error: "gone" }
  await claimVerifiedPhone(deps, { userId, phone, name: updated.name })
  return { ok: true, userId }
}

async function changeProfilePhone(deps: Deps, userId: string, phone: string): Promise<ApplyVerifiedResult> {
  const { db } = deps
  const [account] = await db
    .select({
      name: user.name,
      email: user.email,
      banned: user.banned,
      phone: user.phoneNumber,
      phoneVerified: user.phoneNumberVerified,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)
  if (!account || account.banned) return { ok: false, error: "gone" }

  const holder = await findPhoneHolder(deps, phone)
  if (!isPhoneFree(holder, userId)) return { ok: false, error: "taken" }
  if (holder && holder.id !== userId) await removePhone(deps, holder, phone, false)

  await db
    .update(user)
    .set({
      phoneNumber: phone,
      phoneNumberVerified: true,
      // Without a real email, the technical one follows the phone (lib/auth/profile.ts).
      ...(isPhoneAccountEmail(account.email) ? { email: phoneAccountEmail(digits(phone)) } : {}),
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId))
  await claimVerifiedPhone(deps, { userId, phone, name: account.name })
  return { ok: true, userId, previousPhone: account.phone, previousPhoneVerified: account.phoneVerified }
}

/** Nothing changes yet: the person sets the password with the code (recoverPasswordByPhone). */
async function approveRecovery(deps: Deps, userId: string, phone: string): Promise<ApplyVerifiedResult> {
  const [account] = await deps.db.select(recoveryColumns).from(user).where(eq(user.id, userId)).limit(1)
  if (!account || account.phone !== phone || !canRecoverByPhone(account)) return { ok: false, error: "gone" }
  return { ok: true, userId }
}

// ── "It was not me": the team reverts ────────────────────────────────────────

/** Undoes what a verified request did. The row is the one before marking it reverted. */
export async function revertVerifiedRequest(deps: Deps, row: PhoneRequestRow): Promise<{ userId: string | null }> {
  const { db } = deps
  if (!row.userId) return { userId: null }
  const userId = row.userId
  const [account] = await db
    .select({
      id: user.id,
      role: user.role,
      email: user.email,
      emailVerified: user.emailVerified,
      phone: user.phoneNumber,
      phoneVerified: user.phoneNumberVerified,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)
  if (!account) return { userId: null }

  if (row.purpose === "recuperar") {
    // Not used yet: being "reverted" is enough, the code does not open anything anymore.
    if (row.passwordChangedAt) {
      // Someone else set the password: blocked until the team talks to the owner.
      await db
        .update(user)
        .set({ banned: true, banReason: "phone_recovery_reverted", updatedAt: new Date() })
        .where(eq(user.id, userId))
      await db.delete(session).where(eq(session.userId, userId))
    }
    return { userId }
  }

  // The account does not have that phone anymore: only its sessions close.
  if (account.phone !== row.phone) {
    await db.delete(session).where(eq(session.userId, userId))
    return { userId }
  }

  await removePhone(deps, account, row.phone, true)

  // A changed phone goes back to the one before, if nobody took it meanwhile.
  const previous = row.purpose === "perfil" ? row.previousPhone : null
  if (previous && !(await findPhoneHolder(deps, previous))) {
    const [current] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId)).limit(1)
    await db
      .update(user)
      .set({
        phoneNumber: previous,
        phoneNumberVerified: row.previousPhoneVerified ?? false,
        ...(current && isPhoneAccountEmail(current.email) ? { email: phoneAccountEmail(digits(previous)) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId))
  }
  return { userId }
}

// ── "I forgot my password" with the phone ────────────────────────────────────

type RecoveryCandidate = {
  role: string
  banned: boolean
  email: string
  emailVerified: boolean
  phoneVerified: boolean
}

/**
 * Not for blocked accounts. Nor for an account whose owner proved an email and only
 * typed this phone: proving the phone must not hand over someone else's account.
 * Nor for the team (administrators and staff): the request that starts a recovery is
 * public and the team approves it, so a team member could otherwise take another
 * member's account. Their password is reset by an administrator (resetUserPasswordAction).
 */
export function canRecoverByPhone(account: RecoveryCandidate): boolean {
  if (account.role !== "visitante") return false
  if (account.banned) return false
  const realEmail = account.emailVerified && !isPhoneAccountEmail(account.email)
  return account.phoneVerified || !realEmail
}

const recoveryColumns = {
  id: user.id,
  name: user.name,
  role: user.role,
  phone: user.phoneNumber,
  banned: user.banned,
  email: user.email,
  emailVerified: user.emailVerified,
  phoneVerified: user.phoneNumberVerified,
}

/** The account that can recover its password with its phone. */
export async function findPhoneRecoveryAccount({ db }: DbDeps, phone: string): Promise<{ id: string } | null> {
  const [found] = await db.select(recoveryColumns).from(user).where(eq(user.phoneNumber, phone)).limit(1)
  return found && canRecoverByPhone(found) ? { id: found.id } : null
}

export type RecoverByPhoneResult =
  | { ok: true; userId: string }
  /** One answer for "wrong", "not verified yet", "too late", "used" and "no account". */
  | { ok: false; error: "invalid_code" }

/** The team verified the number: the person sets the new password with the same code. */
export async function recoverPasswordByPhone(
  deps: Deps,
  input: { phone: string; code: string; newPassword: string },
): Promise<RecoverByPhoneResult> {
  const { db } = deps
  const spent = await spendVerifiedRecovery(deps, { phone: input.phone, code: input.code })
  if (!spent?.userId) return { ok: false, error: "invalid_code" }

  const [account] = await db
    .select(recoveryColumns)
    .from(user)
    .where(and(eq(user.id, spent.userId), eq(user.phoneNumber, input.phone)))
    .limit(1)
  if (!account || !canRecoverByPhone(account)) return { ok: false, error: "invalid_code" }

  // Someone else had typed this phone without proving it: what they added does not stay.
  if (!account.phoneVerified) await dropContactsExceptPhone(deps, account.id, input.phone)
  await setPassword(deps, account.id, input.newPassword)
  await db.delete(session).where(eq(session.userId, account.id))
  await db
    .update(user)
    .set({ phoneNumberVerified: true, mustChangePassword: false, updatedAt: new Date() })
    .where(eq(user.id, account.id))
  await claimVerifiedPhone(deps, { userId: account.id, phone: input.phone, name: account.name })
  return { ok: true, userId: account.id }
}
