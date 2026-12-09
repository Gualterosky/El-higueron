import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import { eq } from "drizzle-orm"
import {
  CLOSURE_DAYS,
  closeAccount,
  deleteClosedAccounts,
  listClosingAccounts,
  wasReopenedRecently,
} from "@/lib/auth/close-account"
import { createAuth, type Auth } from "@/lib/auth/create-auth"
import { createEmailCode } from "@/lib/auth/email-codes"
import { createVisitorAccount } from "@/lib/auth/email-verification"
import { findRecoverableAccount, recoverPassword } from "@/lib/auth/password-recovery"
import { phoneAccountEmail } from "@/lib/auth/phone-account"
import {
  closeSessions,
  describeDevice,
  listOpenSessions,
  MAX_SESSION_LABEL_LENGTH,
  normalizeSessionLabel,
  renameSession,
} from "@/lib/auth/sessions"
import type { db as appDb } from "@/lib/db"
import { account, accountClosure, campingPost, climbPost, mediaDeletion, postReply, reservationStatusHistory, contact, contactVerification, reservation, session, sessionLabel, user } from "@/lib/db/schema"
import { buildCodeEmail } from "@/lib/email/code-template"
import { buildSecurityEmail, type SecurityEvent } from "@/lib/email/security-template"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Recover the password, open sessions and closing an account. Nothing is sent. */

const BASE = "http://localhost:3000"
const EMAIL = "ana@prueba.test"
const PASSWORD = "Clave-inicial-1"
const NEW_PASSWORD = "Clave-nueva-2"

let db: TestDb
let close: () => Promise<void>
let auth: Auth
let userId: string
let reopened: [string, string][] = []
const deps = () => ({ auth, db: db as unknown as typeof appDb })

before(async () => {
  ;({ db, close } = await createTestDb())
  auth = createAuth({
    db,
    baseURL: BASE,
    secret: "secreto-solo-para-pruebas-0123456789",
    trustedOrigins: [BASE],
    consumeRateLimit: async () => ({ allowed: true, retryAfter: null }),
    onAccountReopened: (id, locale) => void reopened.push([id, locale]),
  })
})
after(() => close())

beforeEach(async () => {
  reopened = []
  await db.delete(mediaDeletion)
  await db.delete(postReply)
  await db.delete(campingPost)
  await db.delete(reservationStatusHistory)
  await db.delete(reservation)
  await db.delete(climbPost)
  await db.delete(contactVerification)
  await db.delete(contact)
  await db.delete(user)
  userId = await createVisitorAccount(auth, { name: "Ana", email: EMAIL, password: PASSWORD, emailVerified: true })
})

async function signIn(password: string, email = EMAIL, userAgent = "") {
  const response = await auth.handler(
    new Request(`${BASE}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE, "user-agent": userAgent },
      body: JSON.stringify({ email, password }),
    }),
  )
  return response.status
}

async function newCode(owner: Partial<Parameters<typeof createEmailCode>[1]> = {}) {
  const result = await createEmailCode(deps(), { purpose: "recuperar", email: EMAIL, userId, ...owner })
  assert.ok(result.ok)
  return result.code
}
const recover = (code: string, email = EMAIL) => recoverPassword(deps(), { email, code, newPassword: NEW_PASSWORD })
const wrong = (code: string) => (code === "000000" ? "000001" : "000000")
const refused = { ok: false, error: "invalid_code" }

// ── Recovering the password ──────────────────────────────────────────────────

test("the code gives a new password and closes every session", async () => {
  await signIn(PASSWORD)
  await db.update(user).set({ mustChangePassword: true })
  assert.deepEqual(await recover(await newCode()), { ok: true, userId })
  assert.equal((await db.select().from(session)).length, 0)
  assert.equal(await signIn(PASSWORD), 401)
  assert.equal(await signIn(NEW_PASSWORD), 200)
  assert.equal((await db.select().from(user))[0].mustChangePassword, false)
})

test("a wrong, used or unknown code gets the same answer and changes nothing", async () => {
  const code = await newCode()
  assert.deepEqual(await recover(wrong(code)), refused)
  assert.deepEqual(await recover("123456", "nadie@prueba.test"), refused)
  assert.equal(await signIn(PASSWORD), 200)
  assert.equal((await recover(code)).ok, true)
  assert.deepEqual(await recover(code), refused)
})

test("a code asked for something else does not change the password", async () => {
  for (const purpose of ["registro", "ingreso", "perfil"] as const) {
    assert.deepEqual(await recover(await newCode({ purpose })), refused)
  }
  assert.equal(await signIn(PASSWORD), 200)
})

test("the code of one account does not open another", async () => {
  const other = await createVisitorAccount(auth, {
    name: "Otra", email: "otra@prueba.test", password: PASSWORD, emailVerified: true,
  })
  const code = await newCode({ email: "otra@prueba.test", userId: other })
  assert.deepEqual(await recover(code), refused)
  assert.equal(await signIn(PASSWORD), 200)
})

test("the code stops working if the account changes its email", async () => {
  const code = await newCode()
  await db.update(user).set({ email: "nuevo@prueba.test" })
  assert.deepEqual(await recover(code), refused)
  assert.equal(await signIn(PASSWORD, "nuevo@prueba.test"), 200)
})

test("blocked, phone and unproved accounts cannot be recovered by email", async () => {
  const find = (email = EMAIL) => findRecoverableAccount(deps(), email)
  assert.equal((await find())?.id, userId)
  await db.update(user).set({ banned: true })
  assert.equal(await find(), null)
  // Someone who signs in by phone and typed an email that is not proved.
  await db.update(user).set({ banned: false, emailVerified: false, phoneNumber: "+573001112233" })
  assert.equal(await find(), null)
  const technical = phoneAccountEmail("573001112233")
  await db.update(user).set({ email: technical, emailVerified: true })
  assert.equal(await find(technical), null)
})

test("an unproved account goes to the owner of the email, without other contacts", async () => {
  await db.update(user).set({ emailVerified: false })
  await db.insert(contact).values([
    { id: "propio", email: EMAIL },
    { id: "ajeno", phone: "+573009998877", userId },
  ])
  assert.equal((await recover(await newCode())).ok, true)
  const rows = await db.select().from(contact)
  assert.equal(rows.find((row) => row.id === "propio")?.userId, userId)
  assert.equal(rows.find((row) => row.id === "ajeno")?.userId, null)
  assert.equal(await signIn(NEW_PASSWORD), 200)
})

test("an administrator can recover the password too", async () => {
  await db.update(user).set({ role: "administrador" })
  assert.equal((await recover(await newCode())).ok, true)
  assert.equal((await db.select().from(user))[0].role, "administrador")
})

// ── Open sessions ────────────────────────────────────────────────────────────

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605 (KHTML, like Gecko) Version/19.0 Mobile/15E Safari/604"

test("each device is named by its browser and system", () => {
  assert.deepEqual(describeDevice(CHROME), { browser: "Chrome", system: "Windows" })
  assert.deepEqual(describeDevice(IPHONE), { browser: "Safari", system: "iPhone" })
  assert.deepEqual(describeDevice(`${CHROME} Edg/140.0`), { browser: "Edge", system: "Windows" })
  assert.deepEqual(describeDevice("Mozilla/5.0 (Linux; Android 16) SamsungBrowser/28.0 Chrome/130.0 Safari/537"), {
    browser: "Samsung Internet", system: "Android",
  })
  assert.deepEqual(describeDevice(null), { browser: null, system: null })
})

test("the list has only that account, this device first, and no secrets", async () => {
  await signIn(PASSWORD, EMAIL, CHROME)
  await signIn(PASSWORD, EMAIL, IPHONE)
  await createVisitorAccount(auth, { name: "Otra", email: "otra@prueba.test", password: PASSWORD, emailVerified: true })
  await signIn(PASSWORD, "otra@prueba.test")
  const rows = await db.select().from(session).where(eq(session.userId, userId))
  const current = rows[0]
  const list = await listOpenSessions(deps(), { userId, currentId: current.id })
  assert.deepEqual(list.map((item) => item.isCurrent), [true, false])
  assert.equal(list[0].id, current.id)
  for (const row of rows) assert.ok(!JSON.stringify(list).includes(row.token))
  await db.update(session).set({ expiresAt: new Date(Date.now() - 1000) })
  assert.deepEqual(await listOpenSessions(deps(), { userId, currentId: current.id }), [])
})

test("closing sessions never touches this one nor another person", async () => {
  for (let i = 0; i < 3; i += 1) await signIn(PASSWORD)
  const other = await createVisitorAccount(auth, {
    name: "Otra", email: "otra@prueba.test", password: PASSWORD, emailVerified: true,
  })
  await signIn(PASSWORD, "otra@prueba.test")
  const mine = await db.select().from(session).where(eq(session.userId, userId))
  const [theirs] = await db.select().from(session).where(eq(session.userId, other))
  const left = async () => (await db.select({ id: session.id }).from(session)).map((row) => row.id).sort()
  const scope = { userId, currentId: mine[0].id }

  await closeSessions(deps(), { ...scope, id: theirs.id })
  await closeSessions(deps(), { ...scope, id: mine[0].id })
  assert.equal((await left()).length, 4)
  await closeSessions(deps(), { ...scope, id: mine[1].id })
  assert.ok(!(await left()).includes(mine[1].id))
  await closeSessions(deps(), scope)
  assert.deepEqual(await left(), [mine[0].id, theirs.id].sort())
})

test("a session name is cleaned and has a limit", () => {
  assert.equal(normalizeSessionLabel("  Motorola   24 "), "Motorola 24")
  assert.equal(normalizeSessionLabel("Portátil\nLenovo​"), "Portátil Lenovo")
  assert.equal(normalizeSessionLabel("   "), "")
  assert.equal(normalizeSessionLabel("a".repeat(MAX_SESSION_LABEL_LENGTH)), "a".repeat(MAX_SESSION_LABEL_LENGTH))
  assert.equal(normalizeSessionLabel("a".repeat(MAX_SESSION_LABEL_LENGTH + 1)), null)
  assert.equal(normalizeSessionLabel(42), null)
})

test("a session gets a name that shows before the browser, and it can be removed", async () => {
  await signIn(PASSWORD, EMAIL, CHROME)
  await signIn(PASSWORD, EMAIL, IPHONE)
  const [current, phone] = await db.select().from(session).where(eq(session.userId, userId))
  const list = () => listOpenSessions(deps(), { userId, currentId: current.id })

  assert.equal(await renameSession(deps(), { userId, id: phone.id, label: "Motorola 24" }), true)
  assert.equal(await renameSession(deps(), { userId, id: current.id, label: "Portátil Lenovo" }), true)
  assert.equal(await renameSession(deps(), { userId, id: phone.id, label: "Mi celular" }), true)
  const named = await list()
  assert.equal(named.find((item) => item.id === current.id)?.label, "Portátil Lenovo")
  const renamed = named.find((item) => item.id === phone.id)
  assert.equal(renamed?.label, "Mi celular")
  // The browser and system do not change.
  assert.deepEqual([renamed?.browser, renamed?.system], ["Safari", "iPhone"])

  assert.equal(await renameSession(deps(), { userId, id: phone.id, label: "" }), true)
  assert.equal((await list()).find((item) => item.id === phone.id)?.label, null)
})

test("nobody names a session of another person or one that ended, and closing it removes the name", async () => {
  await signIn(PASSWORD)
  await signIn(PASSWORD)
  const other = await createVisitorAccount(auth, {
    name: "Otra", email: "otra@prueba.test", password: PASSWORD, emailVerified: true,
  })
  await signIn(PASSWORD, "otra@prueba.test")
  const [current, second] = await db.select().from(session).where(eq(session.userId, userId))
  const [theirs] = await db.select().from(session).where(eq(session.userId, other))

  assert.equal(await renameSession(deps(), { userId, id: theirs.id, label: "Robado" }), false)
  assert.equal(await renameSession(deps(), { userId, id: "no-existe", label: "Nada" }), false)
  await db.update(session).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(session.id, second.id))
  assert.equal(await renameSession(deps(), { userId, id: second.id, label: "Vieja" }), false)
  assert.equal((await db.select().from(sessionLabel)).length, 0)

  await db.update(session).set({ expiresAt: new Date(Date.now() + 60_000) }).where(eq(session.id, second.id))
  assert.equal(await renameSession(deps(), { userId, id: second.id, label: "Tablet" }), true)
  await closeSessions(deps(), { userId, currentId: current.id, id: second.id })
  assert.equal((await db.select().from(sessionLabel)).length, 0)
})

// ── Closing the account ──────────────────────────────────────────────────────

const DAY = 86_400_000
const inDays = (days: number) => new Date(Date.now() + days * DAY)
const closeIt = (password = PASSWORD, now?: Date) =>
  closeAccount(deps(), { userId, password, locale: "en", now })

async function addHistory() {
  await db.insert(contact).values({ id: "c1", email: EMAIL, userId, emailVerified: true })
  await db.insert(reservation).values({
    id: "r1", type: "camping", name: "Ana", contactInfo: EMAIL, contactId: "c1", numberOfPeople: 2, arrivalDate: "2020-01-01",
  })
  await db.insert(climbPost).values({
    id: "p1", authorName: "Ana", ascentDate: "2026-12-01", routeId: "", comment: "hola", contactInfo: EMAIL, contactId: "c1", rating: 5,
  })
}

test("closing blocks the account for 30 days and deletes nothing yet", async () => {
  await signIn(PASSWORD)
  await newCode()
  await addHistory()
  const result = await closeIt()
  assert.ok(result.ok)
  assert.equal(CLOSURE_DAYS, 30)
  assert.ok(Math.abs(result.deleteAt.getTime() - inDays(30).getTime()) < 60_000)
  assert.equal((await db.select().from(session)).length, 0)
  assert.equal((await db.select().from(contactVerification)).length, 0)
  assert.equal((await db.select().from(user)).length, 1)
  assert.equal((await db.select().from(contact))[0].userId, userId)
  assert.deepEqual([...(await listClosingAccounts(deps())).keys()], [userId])
  assert.deepEqual(await deleteClosedAccounts(deps(), inDays(29.9)), [])
  assert.equal((await db.select().from(user)).length, 1)
})

test("signing in on time cancels it, with everything as it was", async () => {
  await addHistory()
  await closeIt(PASSWORD, inDays(-29.9))
  assert.equal(await signIn(PASSWORD), 200)
  assert.deepEqual(reopened, [[userId, "en"]])
  assert.equal(await wasReopenedRecently(deps(), userId), true)
  assert.equal((await listClosingAccounts(deps())).size, 0)
  const [kept] = await db.select().from(contact)
  assert.equal(kept.userId, userId)
  assert.equal(kept.emailVerified, true)
  assert.deepEqual(await deleteClosedAccounts(deps(), inDays(400)), [])
  // Later sign-ins are normal ones.
  assert.equal(await signIn(PASSWORD), 200)
  assert.equal(reopened.length, 1)
})

test("a wrong password does not recover it", async () => {
  await closeIt()
  assert.equal(await signIn("otra-clave-1"), 401)
  assert.equal((await listClosingAccounts(deps())).size, 1)
})

test("a blocked account is not recovered by trying to sign in", async () => {
  await closeIt()
  await db.update(user).set({ banned: true })
  assert.notEqual(await signIn(PASSWORD), 200)
  assert.equal((await listClosingAccounts(deps())).size, 1)
  assert.deepEqual(reopened, [])
})

test("recovering the password is not enough: it has to sign in", async () => {
  await closeIt()
  assert.equal((await recover(await newCode())).ok, true)
  assert.equal((await listClosingAccounts(deps())).size, 1)
  assert.equal(await signIn(NEW_PASSWORD), 200)
  assert.equal((await listClosingAccounts(deps())).size, 0)
})

test("it can be closed again, and the 30 days start over", async () => {
  await closeIt(PASSWORD, inDays(-20))
  await signIn(PASSWORD)
  await closeIt()
  assert.deepEqual(await deleteClosedAccounts(deps(), inDays(15)), [])
  assert.equal((await deleteClosedAccounts(deps(), inDays(31))).length, 1)
})

test("after 30 days nobody can sign in, even if the cron is late", async () => {
  await closeIt(PASSWORD, inDays(-30.1))
  assert.equal(await signIn(PASSWORD), 401)
  assert.deepEqual(reopened, [])
  assert.equal((await db.select().from(session)).length, 0)
})

const PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/a.jpg"
const SHARED = "https://res.cloudinary.com/demo/image/upload/v1/b.jpg"
const booking = (id: string, extra: Partial<typeof reservation.$inferInsert> = {}) =>
  db.insert(reservation).values({
    id, type: "camping", name: "Ana", contactInfo: EMAIL, contactId: "c1", numberOfPeople: 2, arrivalDate: "2020-01-01", ...extra,
  })
const post = (id: string, contactId: string | null, mediaUrls: string[] = []) =>
  db.insert(campingPost).values({
    id, authorName: "X", visitDate: "2026-12-01", comment: "hola", contactInfo: "x", contactId, rating: 5, mediaUrls,
  })
const reply = (id: string, postType: string, postId: string, contactId: string | null = null) =>
  db.insert(postReply).values({ id, postType, postId, authorName: "X", comment: "hola", contactInfo: "x", contactId })
const ids = async (table: typeof reservation | typeof campingPost | typeof postReply | typeof contact) =>
  (await db.select({ id: table.id }).from(table)).map((row) => row.id).sort()

test("after 30 days everything of that person is deleted, and nothing of others", async () => {
  await addHistory()
  await db.insert(contact).values({ id: "ajeno", email: "otro@prueba.test" })
  await post("mio", "c1", [PHOTO, SHARED])
  await post("ajeno", "ajeno", [SHARED])
  await reply("en-el-mio", "camping", "mio", "ajeno")
  await reply("mia-en-otro", "camping", "ajeno", "c1")
  await reply("ajena", "camping", "ajeno", "ajeno")
  // Same id in another kind of post: it must not be confused with mine.
  await reply("otro-tipo", "muro", "mio", "ajeno")

  await closeIt(PASSWORD, inDays(-31))
  assert.deepEqual(await deleteClosedAccounts(deps()), [{ email: EMAIL, locale: "en" }])
  for (const table of [user, session, account, accountClosure, climbPost, reservation]) {
    assert.equal((await db.select().from(table)).length, 0)
  }
  assert.deepEqual(await ids(campingPost), ["ajeno"])
  assert.deepEqual(await ids(postReply), ["ajena", "otro-tipo"])
  assert.deepEqual(await ids(contact), ["ajeno"])
  assert.deepEqual((await db.select().from(mediaDeletion)).map((row) => row.url), [PHOTO])
  assert.equal(await signIn(PASSWORD), 401)
})

test("only confirmed bookings are kept, with their contact, not linked", async () => {
  await db.insert(contact).values({ id: "c1", email: EMAIL, userId, emailVerified: true })
  await booking("confirmada", { status: "confirmed" })
  await booking("confirmada-y-cancelada", { status: "cancelled" })
  await booking("cancelada", { status: "cancelled" })
  await booking("sin-confirmar")
  await db.insert(reservationStatusHistory).values([
    { id: "h1", reservationId: "confirmada-y-cancelada", previousStatus: "confirmed", nextStatus: "cancelled" },
    { id: "h2", reservationId: "cancelada", previousStatus: "pending", nextStatus: "cancelled" },
  ])
  await closeIt(PASSWORD, inDays(-31))
  assert.equal((await deleteClosedAccounts(deps())).length, 1)
  assert.deepEqual(await ids(reservation), ["confirmada"])
  const [left] = await db.select().from(contact)
  assert.deepEqual([left.id, left.userId, left.emailVerified], ["c1", null, false])
})

test("a phone, or an email without proof, deletes nothing", async () => {
  await db.insert(contact).values([
    { id: "telefono", phone: "+573009998877", userId },
    { id: "correo", email: "ajeno@prueba.test", userId, emailVerified: false },
  ])
  await post("p-telefono", "telefono")
  await post("p-correo", "correo")
  await booking("r-telefono", { contactId: "telefono" })
  await closeIt(PASSWORD, inDays(-31))
  assert.equal((await deleteClosedAccounts(deps())).length, 1)
  assert.deepEqual(await ids(campingPost), ["p-correo", "p-telefono"])
  assert.deepEqual(await ids(reservation), ["r-telefono"])
  assert.deepEqual((await db.select().from(contact)).map((row) => row.userId), [null, null])
})

test("an active booking does not let the account be closed", async () => {
  const today = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10)
  const yesterday = new Date(Date.now() - 29 * 3600_000).toISOString().slice(0, 10)
  await db.insert(contact).values([
    { id: "c1", email: EMAIL, userId, emailVerified: true },
    { id: "telefono", phone: "+573009998877", userId },
  ])
  await booking("r1", { arrivalDate: "2099-01-01" })
  const set = (values: Partial<typeof reservation.$inferInsert>) => db.update(reservation).set(values)
  const blocked = { ok: false, error: "active_booking" }

  assert.deepEqual(await closeIt(), blocked)
  await set({ status: "confirmed" })
  assert.deepEqual(await closeIt(), blocked)
  // Already there: it ends the day they leave.
  await set({ arrivalDate: "2020-01-01", departureDate: today })
  assert.deepEqual(await closeIt(), blocked)
  await set({ arrivalDate: today, departureDate: null, contactId: "telefono" })
  assert.deepEqual(await closeIt(), blocked)
  assert.equal((await db.select().from(accountClosure)).length, 0)

  await set({ arrivalDate: "2020-01-01", departureDate: yesterday })
  assert.equal((await closeIt()).ok, true)
})

test("a cancelled booking lets the account be closed", async () => {
  await db.insert(contact).values({ id: "c1", email: EMAIL, userId, emailVerified: true })
  await booking("r1", { arrivalDate: "2099-01-01", status: "cancelled" })
  assert.equal((await closeIt()).ok, true)
})

test("if they book again without the account, deleting it waits", async () => {
  await db.insert(contact).values({ id: "c1", email: EMAIL, userId, emailVerified: true })
  await closeIt(PASSWORD, inDays(-31))
  await booking("r1", { arrivalDate: "2099-01-01" })
  assert.deepEqual(await deleteClosedAccounts(deps()), [])
  await db.update(reservation).set({ status: "cancelled" })
  assert.equal((await deleteClosedAccounts(deps())).length, 1)
})

test("only closed accounts are deleted, and the team never is", async () => {
  await createVisitorAccount(auth, { name: "Otra", email: "otra@prueba.test", password: PASSWORD, emailVerified: true })
  await closeIt(PASSWORD, inDays(-31))
  await db.update(user).set({ role: "staff" }).where(eq(user.id, userId))
  assert.deepEqual(await deleteClosedAccounts(deps()), [])
  await db.update(user).set({ role: "visitante" }).where(eq(user.id, userId))
  assert.equal((await deleteClosedAccounts(deps())).length, 1)
  assert.deepEqual((await db.select().from(user)).map((row) => row.email), ["otra@prueba.test"])
})

test("an account in use is never deleted, even if the cancelling was not saved", async () => {
  await closeIt(PASSWORD, inDays(-31))
  await db.update(accountClosure).set({ deleteAt: inDays(5) })
  await signIn(PASSWORD)
  await db.update(accountClosure).set({ cancelledAt: null, deleteAt: inDays(-1) })
  assert.deepEqual(await deleteClosedAccounts(deps()), [])
})

test("a technical or unproved email gets no last notice", async () => {
  await db.update(user).set({ email: phoneAccountEmail("573001112233") })
  await closeIt(PASSWORD, inDays(-31))
  assert.deepEqual(await deleteClosedAccounts(deps()), [{ email: null, locale: "en" }])
})

test("the wrong password closes nothing", async () => {
  await signIn(PASSWORD)
  assert.deepEqual(await closeIt("otra-clave"), { ok: false, error: "invalid_password" })
  assert.equal((await db.select().from(session)).length, 1)
  assert.equal((await db.select().from(accountClosure)).length, 0)
})

test("the accounts of the team are not closed from the profile", async () => {
  for (const role of ["staff", "administrador"]) {
    await db.update(user).set({ role })
    assert.deepEqual(await closeIt(), { ok: false, error: "not_allowed" })
  }
  assert.equal((await db.select().from(accountClosure)).length, 0)
})

// ── Emails ───────────────────────────────────────────────────────────────────

test("every notice has both languages and only offers a new password when it helps", () => {
  const build = (event: SecurityEvent, locale: "es" | "en") =>
    buildSecurityEmail({ locale, event, at: new Date("2026-12-03T15:00:00Z"), siteUrl: "https://elhigueron.xyz" })
  for (const event of [
    "password_changed", "password_reset", "login_changed", "account_closed", "account_reopened", "account_deleted",
  ] as const) {
    const es = build(event, "es")
    const en = build(event, "en")
    assert.notEqual(es.subject, en.subject)
    assert.ok(es.html.includes("3/12/2026, 10:00"))
    assert.equal(es.html.includes("/es/login"), event === "account_closed")
    const offers = event === "password_changed" || event === "password_reset"
    assert.equal(es.html.includes("/es/recuperar-contrasena"), offers)
    assert.equal(en.html.includes("/en/recuperar-contrasena"), offers)
  }
})

test("the recovery code is in the body and never in the subject", () => {
  for (const locale of ["es", "en"] as const) {
    const { subject, html } = buildCodeEmail({ locale, purpose: "recuperar", code: "482913", minutes: 10 })
    assert.ok(html.includes("482913"))
    assert.ok(!subject.includes("482913"))
  }
})

test("the closing email says until when it can be recovered", () => {
  const { html } = buildSecurityEmail({
    locale: "es", event: "account_closed", at: new Date("2026-12-03T15:00:00Z"),
    deleteAt: new Date("2027-01-02T15:00:00Z"), siteUrl: "https://elhigueron.xyz",
  })
  assert.ok(html.includes("2/1/2027, 10:00"))
})
