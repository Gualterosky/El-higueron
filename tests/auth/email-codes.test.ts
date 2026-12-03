import "../helpers/env"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { after, before, beforeEach, test } from "node:test"
import { eq } from "drizzle-orm"
import { createAuth, type Auth } from "@/lib/auth/create-auth"
import {
  consumeEmailCode,
  createEmailCode,
  deleteOldEmailCodes,
  MAX_CODE_ATTEMPTS,
} from "@/lib/auth/email-codes"
import {
  completeEmailRegistration,
  createVisitorAccount,
  findUnverifiedAccount,
  isEmailTaken,
  verifyAccountEmail,
} from "@/lib/auth/email-verification"
import { contact, contactVerification, privacyConsent, session, user } from "@/lib/db/schema"
import type { db as appDb } from "@/lib/db"
import { buildCodeEmail } from "@/lib/email/code-template"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Codes sent by email, against a Postgres in memory. Nothing is sent. */

const BASE = "http://localhost:3000"
const EMAIL = "ana@prueba.test"
const PASSWORD = "Clave-inicial-1"

let db: TestDb
let client: Awaited<ReturnType<typeof createTestDb>>["client"]
let close: () => Promise<void>
let auth: Auth
const deps = () => ({ auth, db: db as unknown as typeof appDb })

before(async () => {
  ;({ db, client, close } = await createTestDb())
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
  await db.delete(contactVerification)
  await db.delete(contact)
  await db.delete(privacyConsent)
  await db.delete(user)
})

const registro = { purpose: "registro", email: EMAIL } as const
const later = (seconds: number) => new Date(Date.now() + seconds * 1000)
const wrong = (code: string) => (code === "000000" ? "000001" : "000000")

async function newCode(owner: Parameters<typeof createEmailCode>[1], now?: Date) {
  const result = await createEmailCode(deps(), owner, now)
  assert.ok(result.ok)
  return result
}

async function signIn(path: string, body: unknown) {
  const response = await auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify(body),
    }),
  )
  return { status: response.status, body: (await response.json()) as { code?: string } }
}
const signInEmail = (password = PASSWORD, email = EMAIL) => signIn("/sign-in/email", { email, password })

const register = (code: string, password = PASSWORD) =>
  completeEmailRegistration(deps(), { name: "Ana", email: EMAIL, password, code })

const oldAccount = (email = EMAIL, password = PASSWORD) =>
  createVisitorAccount(auth, { name: "Vieja", email, password, emailVerified: false })

// ── The code itself ──────────────────────────────────────────────────────────

test("a code has six digits, works once and is stored only as a hash", async () => {
  const { code } = await newCode(registro)
  assert.match(code, /^\d{6}$/)
  assert.ok(!JSON.stringify(await db.select().from(contactVerification)).includes(code))
  assert.equal((await consumeEmailCode(deps(), { ...registro, code })).ok, true)
  assert.deepEqual(await consumeEmailCode(deps(), { ...registro, code }), {
    ok: false,
    error: "expired_code",
  })
})

test("after too many tries not even the right code works", async () => {
  const { code } = await newCode(registro)
  for (let i = 0; i < MAX_CODE_ATTEMPTS; i += 1) {
    const result = await consumeEmailCode(deps(), { ...registro, code: wrong(code) })
    assert.deepEqual(result, { ok: false, error: "invalid_code" })
  }
  assert.equal((await consumeEmailCode(deps(), { ...registro, code })).ok, false)
})

test("two requests at once cannot use the same code twice", async () => {
  const { code } = await newCode(registro)
  const results = await Promise.all([1, 2].map(() => consumeEmailCode(deps(), { ...registro, code })))
  assert.equal(results.filter((result) => result.ok).length, 1)
})

test("a code expires, and an old one stops working when another is sent", async () => {
  const first = await newCode(registro)
  assert.equal((await consumeEmailCode(deps(), { ...registro, code: first.code }, later(601))).ok, false)
  const second = await newCode(registro, later(61))
  if (first.code !== second.code) {
    assert.equal((await consumeEmailCode(deps(), { ...registro, code: first.code }, later(62))).ok, false)
  }
  assert.equal((await consumeEmailCode(deps(), { ...registro, code: second.code }, later(62))).ok, true)
})

test("another code can be asked only after one minute", async () => {
  await newCode(registro)
  assert.deepEqual(await createEmailCode(deps(), registro, later(59)), { ok: false, error: "wait" })
  await newCode(registro, later(61))
})

test("a code does not work for another email, purpose or account", async () => {
  const id = await oldAccount("luis@prueba.test")
  const { code } = await newCode(registro)
  for (const owner of [
    { purpose: "registro", email: "otra@prueba.test" },
    { purpose: "ingreso", email: EMAIL },
    { purpose: "perfil", email: EMAIL, userId: id },
  ] as const) {
    assert.equal((await consumeEmailCode(deps(), { ...owner, code })).ok, false)
  }
})

test("old codes are deleted and recent ones stay", async () => {
  await newCode(registro, later(-3 * 24 * 3600))
  await newCode({ ...registro, email: "luis@prueba.test" })
  await deleteOldEmailCodes(deps())
  const rows = await db.select().from(contactVerification)
  assert.deepEqual(rows.map((row) => row.target), ["luis@prueba.test"])
})

test("the email shows the code only in the body, in both languages", () => {
  for (const locale of ["es", "en"] as const) {
    for (const purpose of ["registro", "ingreso", "perfil"] as const) {
      const mail = buildCodeEmail({ locale, purpose, code: "123456", minutes: 10 })
      assert.ok(mail.html.includes("123456"))
      assert.ok(!mail.subject.includes("123456"))
    }
  }
})

// ── Registration ─────────────────────────────────────────────────────────────

test("without the code there is no account", async () => {
  const { code } = await newCode(registro)
  assert.equal((await register(wrong(code))).ok, false)
  assert.equal((await db.select().from(user)).length, 0)
})

test("with the code: verified account, linked bookings, consent and sign-in", async () => {
  await db.insert(contact).values({ id: "c1", email: EMAIL, name: "Anita" })
  const { id, code } = await newCode(registro)
  await db.insert(privacyConsent).values({
    id: "p1", subjectType: "registro", subjectId: id, purpose: "data_processing", policyVersion: "x",
  })
  const result = await register(code)
  assert.ok(result.ok)
  const [row] = await db.select().from(user)
  assert.equal(row.emailVerified, true)
  assert.equal(row.role, "visitante")
  const [linked] = await db.select().from(contact)
  assert.deepEqual(
    [linked.userId, linked.emailVerified, linked.name],
    [result.userId, true, "Anita"],
  )
  assert.equal((await db.select().from(privacyConsent))[0].subjectId, result.userId)
  assert.equal((await signInEmail()).status, 200)
})

test("a verified account, or one of the team, cannot be taken over", async () => {
  const id = await createVisitorAccount(auth, {
    name: "Ana", email: EMAIL, password: PASSWORD, emailVerified: true,
  })
  assert.equal(await isEmailTaken(deps(), EMAIL), true)
  const { code } = await newCode(registro)
  assert.deepEqual(await register(code, "Otra-clave-9"), { ok: false, error: "taken" })
  assert.equal((await signInEmail()).status, 200)

  await db.update(user).set({ emailVerified: false, role: "staff" }).where(eq(user.id, id))
  assert.equal(await isEmailTaken(deps(), EMAIL), true)
})

test("an account opened by a stranger with my email becomes mine, without their things", async () => {
  const id = await oldAccount(EMAIL, "Clave-del-extrano-1")
  await db.insert(session).values({ id: "s", token: "t", userId: id, expiresAt: later(3600) })
  await db.insert(contact).values([
    { id: "mine", email: EMAIL, userId: id },
    { id: "theirs", phone: "+573009998877", userId: id },
  ])
  const { code } = await newCode(registro)
  assert.deepEqual(await register(code), { ok: true, userId: id })
  assert.equal((await db.select().from(session)).length, 0)
  assert.equal((await signInEmail("Clave-del-extrano-1")).status, 401)
  assert.equal((await signInEmail()).status, 200)
  const [theirs] = await db.select().from(contact).where(eq(contact.id, "theirs"))
  assert.equal(theirs.userId, null)
})

test("someone who signs in by phone keeps their account if the email was not theirs", async () => {
  const id = await oldAccount()
  await db.update(user).set({ phoneNumber: "+573001112233" }).where(eq(user.id, id))
  const { code } = await newCode(registro)
  const result = await register(code, "Clave-de-ana-22")
  assert.ok(result.ok && result.userId !== id)
  const [old] = await db.select().from(user).where(eq(user.id, id))
  assert.equal(old.email, "phone-573001112233@phone.elhigueron.xyz")
  const byPhone = await signIn("/sign-in/phone-number", {
    phoneNumber: "+573001112233", password: PASSWORD,
  })
  assert.equal(byPhone.status, 200)
})

test("creating the same email twice fails instead of pretending", async () => {
  await oldAccount()
  await assert.rejects(oldAccount())
})

// ── Signing in with an old account ───────────────────────────────────────────

test("without a verified email nobody signs in with it, but the phone still works", async () => {
  const id = await oldAccount()
  await db.update(user).set({ phoneNumber: "+573001112233" }).where(eq(user.id, id))
  const blocked = await signInEmail()
  assert.equal(blocked.status, 403)
  assert.equal(blocked.body.code, "EMAIL_NOT_VERIFIED")
  assert.equal((await signInEmail("otra-clave")).status, 401)
  assert.equal((await db.select().from(session)).length, 0)
  const byPhone = await signIn("/sign-in/phone-number", {
    phoneNumber: "+573001112233", password: PASSWORD,
  })
  assert.equal(byPhone.status, 200)
})

test("password and code together open the account and link its bookings", async () => {
  const stranger = await oldAccount("otra@prueba.test")
  const id = await oldAccount()
  await db.insert(contact).values({ id: "c1", email: EMAIL, userId: stranger })
  const { code } = await newCode({ purpose: "ingreso", email: EMAIL, userId: id })

  const bad = await verifyAccountEmail(deps(), { email: EMAIL, password: "otra-clave", code })
  assert.deepEqual(bad, { ok: false, error: "invalid_login" })
  const noCode = await verifyAccountEmail(deps(), { email: EMAIL, password: PASSWORD, code: wrong(code) })
  assert.deepEqual(noCode, { ok: false, error: "invalid_code" })

  const good = await verifyAccountEmail(deps(), { email: EMAIL, password: PASSWORD, code })
  assert.deepEqual(good, { ok: true })
  assert.equal((await signInEmail()).status, 200)
  assert.equal((await db.select().from(contact))[0].userId, id)
})

test("no code is offered to verified, blocked, phone-only or unknown accounts", async () => {
  const id = await oldAccount()
  const find = (email = EMAIL, password = PASSWORD) =>
    findUnverifiedAccount({ auth }, { email, password })
  assert.equal((await find())?.id, id)
  assert.equal(await find(EMAIL, "otra-clave"), null)
  assert.equal(await find("nadie@prueba.test"), null)
  await db.update(user).set({ banned: true })
  assert.equal(await find(), null)
  await db.update(user).set({ banned: false, emailVerified: true })
  assert.equal(await find(), null)
  await oldAccount("phone-573001112233@phone.elhigueron.xyz")
  assert.equal(await find("phone-573001112233@phone.elhigueron.xyz"), null)
})

// ── The migration ────────────────────────────────────────────────────────────

test("migration 0028 keeps the team inside and closes only unproven email sessions", async () => {
  await db.insert(user).values([
    { id: "admin", name: "A", email: "admin@prueba.test", role: "administrador" },
    { id: "staff", name: "S", email: "staff@prueba.test", role: "staff" },
    { id: "correo", name: "V", email: "v@prueba.test" },
    { id: "listo", name: "L", email: "l@prueba.test", emailVerified: true },
    { id: "tel", name: "T", email: "phone-57300@phone.elhigueron.xyz" },
  ])
  for (const userId of ["admin", "staff", "correo", "listo", "tel"]) {
    await db.insert(session).values({ id: userId, token: userId, userId, expiresAt: later(3600) })
  }
  const statements = readFileSync("drizzle/0028_fixed_morbius.sql", "utf8").split("--> statement-breakpoint")
  for (const sql of statements.filter((text) => /UPDATE "user"|DELETE FROM/.test(text))) {
    await client.exec(sql)
  }
  const open = (await db.select().from(session)).map((row) => row.userId).sort()
  assert.deepEqual(open, ["admin", "listo", "staff", "tel"])
  const verified = await db.select().from(user).where(eq(user.emailVerified, true))
  assert.deepEqual(verified.map((row) => row.id).sort(), ["admin", "listo", "staff"])
})
