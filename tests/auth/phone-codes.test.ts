import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import { eq } from "drizzle-orm"
import { createAuth, type Auth } from "@/lib/auth/create-auth"
import { createVisitorAccount } from "@/lib/auth/email-verification"
import { phoneAccountEmail } from "@/lib/auth/phone-account"
import {
  normalizePhoneCode,
  PHONE_CODE_ALPHABET,
  PHONE_CODE_LENGTH,
  phoneCodeMessage,
} from "@/lib/auth/phone-code-format"
import {
  closePhoneRequest,
  createPhoneRequest,
  findPhoneRequest,
  generatePhoneCode,
  listPhoneRequests,
  markPhoneRequestReverted,
} from "@/lib/auth/phone-codes"
import { rejectedMessage, verifiedMessage, whatsappTo } from "@/lib/auth/phone-review-messages"
import {
  applyVerifiedRequest,
  findPhoneRecoveryAccount,
  recoverPasswordByPhone,
  registerPhoneAccount,
  requestAccountPhone,
  requestProfilePhone,
  revertVerifiedRequest,
} from "@/lib/auth/phone-verification"
import type { db as appDb } from "@/lib/db"
import { contact, phoneVerification, privacyConsent, session, user } from "@/lib/db/schema"
import { createTestDb, type TestDb } from "../helpers/test-db"

/**
 * Phones verified by hand by the team (section 35), against a Postgres in memory.
 * Nothing is sent: the person sends the code by WhatsApp and the team compares it.
 */

const BASE = "http://localhost:3000"
const PHONE = "+573001112233"
const OTHER = "+573009998877"
const PASSWORD = "Clave-inicial-1"
const NEW_PASSWORD = "Clave-nueva-2026"

let db: TestDb
let close: () => Promise<void>
let auth: Auth
const deps = () => ({ auth, db: db as unknown as typeof appDb })

before(async () => {
  ;({ db, close } = await createTestDb())
  auth = createAuth({
    db,
    baseURL: BASE,
    secret: "secreto-solo-para-pruebas-0123456789",
    trustedOrigins: [BASE],
    consumeRateLimit: async () => ({ allowed: true, retryAfter: null }),
  })
})
after(() => close())

beforeEach(async () => {
  await db.delete(phoneVerification)
  await db.delete(contact)
  await db.delete(privacyConsent)
  await db.delete(session)
  await db.delete(user)
})

async function signInPhone(phoneNumber = PHONE, password = PASSWORD) {
  const response = await auth.handler(
    new Request(`${BASE}/api/auth/sign-in/phone-number`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify({ phoneNumber, password }),
    }),
  )
  return response.status
}

/** An account opened with a phone, and the request that waits for the team. */
async function registered(phone = PHONE, name = "Ana") {
  const result = await registerPhoneAccount(deps(), { name, phone, password: PASSWORD })
  assert.equal(result.ok, true)
  const userId = (result as { userId: string }).userId
  const [request] = await db.select().from(phoneVerification).where(eq(phoneVerification.userId, userId))
  return { userId, request }
}

/** The team says yes, as phone-review-actions.ts does. */
async function verify(requestId: string, reviewerId: string | null = null) {
  const row = await findPhoneRequest(deps(), requestId)
  assert.ok(row)
  const applied = await applyVerifiedRequest(deps(), row)
  if (!applied.ok) return applied
  await closePhoneRequest(deps(), requestId, {
    status: "verified",
    reviewerId: reviewerId ?? (await reviewer()),
    previousPhone: applied.previousPhone,
    previousPhoneVerified: applied.previousPhoneVerified,
  })
  return applied
}

/** The team undoes it ("it was not me"). */
async function revert(requestId: string) {
  const row = await findPhoneRequest(deps(), requestId)
  assert.ok(row)
  assert.equal(await markPhoneRequestReverted(deps(), requestId, { reviewerId: await reviewer(), reason: "No fue él" }), true)
  await revertVerifiedRequest(deps(), row)
}

let reviewerId: string | null = null
async function reviewer() {
  const [found] = await db.select({ id: user.id }).from(user).where(eq(user.email, "staff@example.com")).limit(1)
  if (found) return found.id
  reviewerId = await createVisitorAccount(auth, {
    name: "Staff",
    email: "staff@example.com",
    password: "Clave-del-staff-1",
    emailVerified: true,
  })
  return reviewerId
}

const account = async (id: string) => (await db.select().from(user).where(eq(user.id, id)).limit(1))[0]
const sessionsOf = async (id: string) => db.select().from(session).where(eq(session.userId, id))

// ── Pure parts ───────────────────────────────────────────────────────────────

test("the WhatsApp message carries the code in both languages", () => {
  assert.match(phoneCodeMessage("AB23CD"), /^Verifico mi número en El Higuerón\. Código: AB23CD$/)
  assert.match(phoneCodeMessage("AB23CD", "en"), /Code: AB23CD$/)
})

test("codes have letters and numbers that cannot be confused", () => {
  for (let i = 0; i < 50; i += 1) {
    const code = generatePhoneCode()
    assert.equal(code.length, PHONE_CODE_LENGTH)
    for (const char of code) assert.ok(PHONE_CODE_ALPHABET.includes(char))
  }
  for (const char of "01OIL") assert.equal(PHONE_CODE_ALPHABET.includes(char), false)
})

test("a typed code ignores case, spaces and dashes", () => {
  assert.equal(normalizePhoneCode(" ab-23 cd "), "AB23CD")
  // 1 is not in the alphabet (it looks like I and L).
  assert.equal(normalizePhoneCode("AB12CD"), null)
  assert.equal(normalizePhoneCode("AB23C"), null)
  assert.equal(normalizePhoneCode("AB23C0"), null)
  assert.equal(normalizePhoneCode(42), null)
})

test("the replies of the team name the person and the phone", () => {
  const verified = verifiedMessage({ purpose: "registro", name: "Ana", phone: PHONE })
  assert.match(verified, /Ana/)
  assert.match(verified, /\+573001112233/)
  assert.match(verified, /Si no fuiste tú/)
  assert.match(verifiedMessage({ purpose: "recuperar", name: "Ana", phone: PHONE }), /No compartas tu contraseña/)
  assert.match(verifiedMessage({ purpose: "recuperar", name: "Ana", phone: PHONE, locale: "en" }), /Don't share/)
  assert.match(rejectedMessage({ name: null, phone: PHONE }), /^Hola, no pudimos/)
  assert.equal(whatsappTo(PHONE, "Hola Ana").startsWith("https://wa.me/573001112233?text=Hola%20Ana"), true)
})

// ── Registration ─────────────────────────────────────────────────────────────

test("registering with a phone opens the account now, with the phone waiting for the team", async () => {
  const { userId, request } = await registered()
  const created = await account(userId)
  assert.equal(created.phoneNumber, PHONE)
  assert.equal(created.phoneNumberVerified, false)
  assert.equal(created.email, phoneAccountEmail("573001112233"))
  assert.equal(request.purpose, "registro")
  assert.equal(request.status, "pending")
  // The person can sign in and see "We are verifying your number".
  assert.equal(await signInPhone(), 200)
})

test("a phone that an account has, or that a request waits for, cannot register again", async () => {
  await registered()
  assert.deepEqual(await registerPhoneAccount(deps(), { name: "Otro", phone: PHONE, password: PASSWORD }), {
    ok: false,
    error: "pending",
  })
  await db.delete(phoneVerification)
  assert.deepEqual(await registerPhoneAccount(deps(), { name: "Otro", phone: PHONE, password: PASSWORD }), {
    ok: false,
    error: "taken",
  })
})

test("only one request waits for each phone", async () => {
  const first = await createPhoneRequest(deps(), { purpose: "recuperar", phone: OTHER, userId: null })
  assert.equal(first.ok, true)
  assert.deepEqual(await createPhoneRequest(deps(), { purpose: "recuperar", phone: OTHER, userId: null }), {
    ok: false,
    error: "pending",
  })
})

test("verifying a registration marks the phone as verified, once", async () => {
  const { userId, request } = await registered()
  const result = await verify(request.id)
  assert.equal(result.ok, true)
  assert.equal((await account(userId)).phoneNumberVerified, true)
  // Two reviewers at once: only the first decision counts.
  assert.equal(
    await closePhoneRequest(deps(), request.id, { status: "rejected", reviewerId: await reviewer(), reason: "other", note: "x" }),
    false,
  )
})

test("a rejected phone stays unverified and its owner can ask again, but not twice at once", async () => {
  const { userId, request } = await registered()
  assert.equal(await closePhoneRequest(deps(), request.id, {
    status: "rejected",
    reviewerId: await reviewer(),
    reason: "code_mismatch",
    note: null,
  }), true)
  assert.equal((await account(userId)).phoneNumberVerified, false)

  const again = await requestAccountPhone(deps(), { userId })
  assert.equal(again.ok, true)
  assert.deepEqual(await requestAccountPhone(deps(), { userId }), { ok: false, error: "own_pending" })
})

test("reverting a registration takes the phone away and closes the sessions", async () => {
  const { userId, request } = await registered()
  await verify(request.id)
  assert.equal(await signInPhone(), 200)
  assert.ok((await sessionsOf(userId)).length > 0)

  await revert(request.id)
  const after = await account(userId)
  assert.equal(after.phoneNumber, null)
  assert.equal(after.phoneNumberVerified, false)
  // The technical email was the phone's: the phone can open another account.
  assert.notEqual(after.email, phoneAccountEmail("573001112233"))
  assert.equal((await sessionsOf(userId)).length, 0)
  assert.equal((await findPhoneRequest(deps(), request.id))?.status, "reverted")
  assert.equal((await registerPhoneAccount(deps(), { name: "Dueño", phone: PHONE, password: PASSWORD })).ok, true)
})

// ── "My profile" ─────────────────────────────────────────────────────────────

test("a new phone of the profile is saved only when verified, and reverting puts back the old one", async () => {
  const { userId, request } = await registered()
  await verify(request.id)

  const asked = await requestProfilePhone(deps(), { userId, phone: OTHER })
  assert.equal(asked.ok, true)
  assert.equal((await account(userId)).phoneNumber, PHONE)
  assert.deepEqual(await requestProfilePhone(deps(), { userId, phone: "+573005554433" }), {
    ok: false,
    error: "own_pending",
  })

  const changeId = (asked as { id: string }).id
  const applied = await verify(changeId)
  assert.equal(applied.ok, true)
  let now = await account(userId)
  assert.equal(now.phoneNumber, OTHER)
  assert.equal(now.phoneNumberVerified, true)
  assert.equal(now.email, phoneAccountEmail("573009998877"))
  assert.equal((await findPhoneRequest(deps(), changeId))?.previousPhone, PHONE)

  await revert(changeId)
  now = await account(userId)
  assert.equal(now.phoneNumber, PHONE)
  assert.equal(now.phoneNumberVerified, true)
  assert.equal(now.email, phoneAccountEmail("573001112233"))
})

test("a profile cannot ask for a phone that another account verified", async () => {
  const first = await registered(PHONE, "Ana")
  await verify(first.request.id)
  const second = await registered(OTHER, "Beto")
  await verify(second.request.id)
  assert.deepEqual(await requestProfilePhone(deps(), { userId: second.userId, phone: PHONE }), {
    ok: false,
    error: "taken",
  })
})

// ── "I forgot my password" ───────────────────────────────────────────────────

async function recovery(userId: string | null, phone = PHONE) {
  const created = await createPhoneRequest(deps(), { purpose: "recuperar", phone, userId })
  assert.equal(created.ok, true)
  return created as { ok: true; id: string; code: string }
}

test("the password changes with phone and code only after the team verifies it, once", async () => {
  const { userId, request } = await registered()
  await verify(request.id)
  const { id, code } = await recovery(userId)

  const early = await recoverPasswordByPhone(deps(), { phone: PHONE, code, newPassword: NEW_PASSWORD })
  assert.deepEqual(early, { ok: false, error: "invalid_code" })

  await verify(id)
  assert.deepEqual(await recoverPasswordByPhone(deps(), { phone: PHONE, code: "ZZZZZZ", newPassword: NEW_PASSWORD }), {
    ok: false,
    error: "invalid_code",
  })
  assert.deepEqual(await recoverPasswordByPhone(deps(), { phone: PHONE, code, newPassword: NEW_PASSWORD }), {
    ok: true,
    userId,
  })
  assert.equal(await signInPhone(PHONE, NEW_PASSWORD), 200)
  assert.deepEqual(await recoverPasswordByPhone(deps(), { phone: PHONE, code, newPassword: "Otra-clave-9999" }), {
    ok: false,
    error: "invalid_code",
  })
})

test("a verified recovery expires 48 hours after the team's answer", async () => {
  const { userId, request } = await registered()
  await verify(request.id)
  const { id, code } = await recovery(userId)
  await verify(id)
  await db
    .update(phoneVerification)
    .set({ reviewedAt: new Date(Date.now() - 49 * 60 * 60 * 1000) })
    .where(eq(phoneVerification.id, id))
  assert.deepEqual(await recoverPasswordByPhone(deps(), { phone: PHONE, code, newPassword: NEW_PASSWORD }), {
    ok: false,
    error: "invalid_code",
  })
})

test("reverting a recovery that was used blocks the account", async () => {
  const { userId, request } = await registered()
  await verify(request.id)
  const { id, code } = await recovery(userId)
  await verify(id)
  await recoverPasswordByPhone(deps(), { phone: PHONE, code, newPassword: NEW_PASSWORD })
  assert.equal(await signInPhone(PHONE, NEW_PASSWORD), 200)

  await revert(id)
  assert.equal((await account(userId)).banned, true)
  assert.equal((await sessionsOf(userId)).length, 0)
})

test("a recovery of a phone without an account can only be rejected", async () => {
  const { id } = await recovery(null, OTHER)
  assert.deepEqual(await verify(id), { ok: false, error: "no_account" })
})

test("an account with a proved email cannot be recovered through a phone it never proved", async () => {
  const id = await createVisitorAccount(auth, {
    name: "Carla",
    email: "carla@example.com",
    password: PASSWORD,
    emailVerified: true,
  })
  await db.update(user).set({ phoneNumber: PHONE, phoneNumberVerified: false }).where(eq(user.id, id))
  assert.equal(await findPhoneRecoveryAccount(deps(), PHONE), null)
  await db.update(user).set({ phoneNumberVerified: true }).where(eq(user.id, id))
  assert.deepEqual(await findPhoneRecoveryAccount(deps(), PHONE), { id })
})

// ── Panel ────────────────────────────────────────────────────────────────────

test("the panel lists pending requests oldest first, and decisions with their reviewer", async () => {
  const first = await registered(PHONE, "Ana")
  const second = await registered(OTHER, "Beto")
  await verify(second.request.id)

  const { pending, history } = await listPhoneRequests(deps())
  assert.deepEqual(pending.map((item) => [item.userName, item.code]), [["Ana", first.request.code]])
  assert.equal(history.length, 1)
  assert.equal(history[0].userName, "Beto")
  assert.equal(history[0].status, "verified")
  assert.equal(history[0].reviewerName, "Staff")
  assert.ok(reviewerId)
})
