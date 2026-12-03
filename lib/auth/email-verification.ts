import { and, eq } from "drizzle-orm"
import type { Auth } from "@/lib/auth/create-auth"
import { consumeEmailCode, type ConsumeCodeResult } from "@/lib/auth/email-codes"
import { dropOtherContacts, setPassword } from "@/lib/auth/password-recovery"
import { isPhoneAccountEmail, phoneAccountEmail } from "@/lib/auth/phone-account"
import { claimVerifiedEmail } from "@/lib/contacts/claim"
import type { db as appDb } from "@/lib/db"
import { privacyConsent, session, user } from "@/lib/db/schema"

/**
 * What a correct code allows: opening an account or signing in to an old one.
 * Limits and emails are handled by the Server Actions in actions.ts. Not a
 * Server Action on purpose.
 */

type Deps = { auth: Auth; db: Pick<typeof appDb, "select" | "insert" | "update" | "delete"> }

type CodeError = Extract<ConsumeCodeResult, { ok: false }>["error"]

/** Creates a visitor account. Throws if the email is taken. Opens no session. */
export async function createVisitorAccount(
  auth: Auth,
  input: { name: string; email: string; password: string; emailVerified: boolean },
): Promise<string> {
  const result = await auth.api.createUser({
    body: {
      name: input.name,
      email: input.email,
      password: input.password,
      // The plugin types `role` as "user" | "admin", but it writes the string as it is.
      role: "visitante" as "user",
      data: { emailVerified: input.emailVerified },
    },
  })
  return result.user.id
}

/** True when the email belongs to an account that must not be touched by the form. */
export async function isEmailTaken({ db }: Pick<Deps, "db">, email: string): Promise<boolean> {
  const [existing] = await db
    .select({ role: user.role, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.email, email))
    .limit(1)
  return Boolean(existing && (existing.emailVerified || existing.role !== "visitante"))
}

export type CompleteRegistrationResult =
  | { ok: true; userId: string }
  | { ok: false; error: CodeError | "taken" }

/** The account is created here, after the code: nobody can reserve another person's email. */
export async function completeEmailRegistration(
  deps: Deps,
  input: { name: string; email: string; password: string; code: string },
): Promise<CompleteRegistrationResult> {
  const { auth, db } = deps
  const { name, email, password, code } = input

  const consumed = await consumeEmailCode(deps, { purpose: "registro", email, code })
  if (!consumed.ok) return consumed
  if (await isEmailTaken(deps, email)) return { ok: false, error: "taken" }

  const [old] = await db
    .select({ id: user.id, phoneNumber: user.phoneNumber })
    .from(user)
    .where(eq(user.email, email))
    .limit(1)

  let userId: string
  if (old && !old.phoneNumber) {
    // Opened before codes existed and never verified: it goes to the real owner of
    // the email, without anything that came from another email or phone.
    userId = old.id
    await db.delete(session).where(eq(session.userId, userId))
    await dropOtherContacts(deps, userId, email)
    await setPassword(deps, userId, password)
    await db
      .update(user)
      .set({ name, emailVerified: true, mustChangePassword: false, updatedAt: new Date() })
      .where(eq(user.id, userId))
  } else {
    if (old?.phoneNumber) {
      // Someone who signs in by phone typed this email by mistake: they keep their
      // account with the phone, and the email goes to its owner.
      await db
        .update(user)
        .set({ email: phoneAccountEmail(old.phoneNumber.replace(/\D/g, "")), updatedAt: new Date() })
        .where(eq(user.id, old.id))
    }
    userId = await createVisitorAccount(auth, { name, email, password, emailVerified: true })
  }

  // The consent was recorded when the code was sent.
  await db
    .update(privacyConsent)
    .set({ subjectId: userId })
    .where(and(eq(privacyConsent.subjectType, "registro"), eq(privacyConsent.subjectId, consumed.id)))
  await claimVerifiedEmail(deps, { userId, email, name })
  return { ok: true, userId }
}

/** The account with that email and password that still has to prove its email. */
export async function findUnverifiedAccount(
  { auth }: Pick<Deps, "auth">,
  input: { email: string; password: string },
): Promise<{ id: string; name: string } | null> {
  if (isPhoneAccountEmail(input.email)) return null
  const { internalAdapter, password } = await auth.$context
  const found = await internalAdapter.findUserByEmail(input.email, { includeAccounts: true })
  const hash = found?.accounts.find((item) => item.providerId === "credential")?.password
  if (!found || !hash) {
    // Same time as a real check, so the answer does not say whether the account exists.
    await password.hash(input.password)
    return null
  }
  if (!(await password.verify({ hash, password: input.password }))) return null
  if (found.user.emailVerified || (found.user as { banned?: boolean }).banned) return null
  return { id: found.user.id, name: found.user.name }
}

export type VerifyAccountResult = { ok: true } | { ok: false; error: CodeError | "invalid_login" }

/** Needs the password AND the code: one of them alone opens nothing. */
export async function verifyAccountEmail(
  deps: Deps,
  input: { email: string; password: string; code: string },
): Promise<VerifyAccountResult> {
  const { email, code } = input
  const account = await findUnverifiedAccount(deps, input)
  if (!account) return { ok: false, error: "invalid_login" }

  const consumed = await consumeEmailCode(deps, {
    purpose: "ingreso",
    email,
    userId: account.id,
    code,
  })
  if (!consumed.ok) return consumed

  // The email in the condition: it may have changed while the code was on its way.
  const updated = await deps.db
    .update(user)
    .set({ emailVerified: true, updatedAt: new Date() })
    .where(and(eq(user.id, account.id), eq(user.email, email)))
    .returning({ id: user.id })
  if (updated.length === 0) return { ok: false, error: "invalid_login" }

  await claimVerifiedEmail(deps, { userId: account.id, email, name: account.name })
  return { ok: true }
}
