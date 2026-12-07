import "../helpers/env"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { after, before, beforeEach, test } from "node:test"
import { eq } from "drizzle-orm"
import { createAuth, type Auth } from "@/lib/auth/create-auth"
import {
  confirmSetup,
  disableWithPassword,
  getTwoFactorStatus,
  removeTwoFactor,
  renewBackupCodes,
  startSetup,
  type TwoFactorSetup,
} from "@/lib/auth/two-factor"
import {
  buildTotpUri,
  canUseTwoFactor,
  manualKeyFromUri,
  needsTwoFactorSetup,
  normalizeBackupCode,
} from "@/lib/auth/two-factor-policy"
import type { db as appDb } from "@/lib/db"
import { session, twoFactor, user } from "@/lib/db/schema"
import { buildSecurityEmail } from "@/lib/email/security-template"
import { createTestDb, type TestDb } from "../helpers/test-db"

/**
 * Second sign-in step (section 33) against the real configuration of lib/auth and a
 * Postgres in memory. The codes of the "app" are computed here, as Google Authenticator does.
 */

const BASE = "http://localhost:3000"
const EMAIL = "admin@prueba.test"
const PHONE = "+573001112233"
const PASSWORD = "Clave-inicial-1"

let db: TestDb
let close: () => Promise<void>
let auth: Auth
let userId: string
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
  await db.delete(user)
  const created = await auth.api.createUser({
    body: { name: "Admin", email: EMAIL, password: PASSWORD, role: "administrador" as "user" },
  })
  userId = created.user.id
  await db.update(user).set({ emailVerified: true, phoneNumber: PHONE }).where(eq(user.id, userId))
})

// ── Helpers ──────────────────────────────────────────────────────────────────

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE, ...headers },
      body: JSON.stringify(body),
    }),
  )
}

function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .filter((value) => !/max-age=0/i.test(value))
    .map((value) => value.split(";")[0])
    .join("; ")
}

const signInEmail = (password = PASSWORD) => post("/sign-in/email", { email: EMAIL, password })
const signInPhone = () => post("/sign-in/phone-number", { phoneNumber: PHONE, password: PASSWORD })
const headersOf = (cookie: string) => new Headers({ cookie, origin: BASE })
const sessionsOf = async () => db.select({ id: session.id }).from(session).where(eq(session.userId, userId))

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  const out: number[] = []
  let bits = 0
  let value = 0
  for (const char of input.replace(/[\s=]/g, "").toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(char)
    bits += 5
    if (bits >= 8) {
      bits -= 8
      out.push((value >>> bits) & 255)
      value &= (1 << bits) - 1
    }
  }
  return Buffer.from(out)
}

/** What the authenticator app shows now (RFC 6238, SHA-1, 6 digits, 30 s). */
function appCode(setup: TwoFactorSetup, windows = 0): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + windows))
  const hash = createHmac("sha1", base32Decode(setup.manualKey)).update(counter).digest()
  const offset = hash[hash.length - 1] & 15
  const number =
    ((hash[offset] & 127) << 24) | (hash[offset + 1] << 16) | (hash[offset + 2] << 8) | hash[offset + 3]
  return String(number % 1_000_000).padStart(6, "0")
}

/** A code far from now: never accepted. */
const oldCode = (setup: TwoFactorSetup) => appCode(setup, -20)

async function turnOn(): Promise<{ setup: TwoFactorSetup; cookie: string }> {
  const cookie = cookieFrom(await signInEmail())
  const started = await startSetup(deps(), {
    headers: headersOf(cookie),
    password: PASSWORD,
    person: { name: "Admin", email: EMAIL },
  })
  assert.ok(started.ok)
  const confirmed = await confirmSetup(deps(), {
    headers: headersOf(cookie),
    userId,
    code: appCode(started.setup),
  })
  assert.deepEqual(confirmed, { ok: true })
  return { setup: started.setup, cookie }
}

async function pendingSignIn(signIn = signInEmail) {
  const response = await signIn()
  assert.equal(response.status, 200)
  const body = (await response.json()) as { twoFactorRedirect?: boolean; user?: unknown }
  return { body, cookie: cookieFrom(response), response }
}

// ── Rules ────────────────────────────────────────────────────────────────────

test("only administrators must have it; staff may; visitors cannot", () => {
  assert.equal(needsTwoFactorSetup({ role: "administrador", twoFactorEnabled: false }), true)
  assert.equal(needsTwoFactorSetup({ role: "administrador", twoFactorEnabled: true }), false)
  assert.equal(needsTwoFactorSetup({ role: "staff", twoFactorEnabled: false }), false)
  assert.equal(needsTwoFactorSetup({ role: "visitante", twoFactorEnabled: false }), false)
  assert.deepEqual(["administrador", "staff", "visitante"].map((role) => canUseTwoFactor(role as never)), [true, true, false])
})

test("the app shows El Higuerón and the name, never the technical email of a phone account", () => {
  const plugin = "otpauth://totp/El%20Higuer%C3%B3n:phone-573@phone.elhigueron.xyz?secret=ABCDEFGHIJKL2345&issuer=X&digits=6&period=30"
  const uri = buildTotpUri(plugin, "Ana Paz")
  assert.equal(
    uri,
    "otpauth://totp/El%20Higuer%C3%B3n:Ana%20Paz?secret=ABCDEFGHIJKL2345&issuer=El+Higuer%C3%B3n&digits=6&period=30",
  )
  assert.equal(manualKeyFromUri(uri ?? ""), "ABCD EFGH IJKL 2345")
  assert.equal(buildTotpUri("https://evil.example/?secret=X", "Ana"), null)
})

test("backup codes are accepted with or without the dash and spaces", () => {
  assert.equal(normalizeBackupCode(" Ab3dE-9xYz1 "), "Ab3dE-9xYz1")
  assert.equal(normalizeBackupCode("Ab3dE9xYz1"), "Ab3dE-9xYz1")
  assert.equal(normalizeBackupCode("Ab3dE-9xYz"), null)
  assert.equal(normalizeBackupCode("123456"), null)
})

// ── Turning it on ────────────────────────────────────────────────────────────

test("a wrong password does not start it", async () => {
  const cookie = cookieFrom(await signInEmail())
  const result = await startSetup(deps(), {
    headers: headersOf(cookie),
    password: "otra-clave-1",
    person: { name: "Admin", email: EMAIL },
  })
  assert.deepEqual(result, { ok: false, error: "invalid_password" })
  assert.equal((await db.select().from(twoFactor)).length, 0)
})

test("scanning without typing a code changes nothing", async () => {
  const cookie = cookieFrom(await signInEmail())
  const started = await startSetup(deps(), { headers: headersOf(cookie), password: PASSWORD, person: { name: "Admin", email: EMAIL } })
  assert.ok(started.ok)
  assert.equal(started.setup.backupCodes.length, 10)
  assert.match(started.setup.qrImage, /^data:image\/svg\+xml;base64,/)
  const { body } = await pendingSignIn()
  assert.ok(body.user, "the password alone still opens the session")
  assert.equal((await getTwoFactorStatus(deps(), userId)).enabled, false)
})

test("a wrong first code does not turn it on", async () => {
  const cookie = cookieFrom(await signInEmail())
  const started = await startSetup(deps(), { headers: headersOf(cookie), password: PASSWORD, person: { name: "Admin", email: EMAIL } })
  assert.ok(started.ok)
  for (const code of [oldCode(started.setup), "12345", "abcdef"]) {
    assert.deepEqual(await confirmSetup(deps(), { headers: headersOf(cookie), userId, code }), { ok: false, error: "invalid_code" })
  }
  assert.equal((await getTwoFactorStatus(deps(), userId)).enabled, false)
})

test("turning it on closes the other sessions and keeps this one", async () => {
  await signInEmail()
  await signInEmail()
  assert.equal((await sessionsOf()).length, 2)
  await turnOn()
  assert.equal((await sessionsOf()).length, 1, "only the session that turned it on (renewed by Better Auth)")
  const status = await getTwoFactorStatus(deps(), userId)
  assert.deepEqual(status, { enabled: true, backupCodesLeft: 10 })
})

// ── Signing in with it on ────────────────────────────────────────────────────

test("with it on, the right password opens no session", async () => {
  await turnOn()
  await db.delete(session)
  for (const signIn of [signInEmail, signInPhone]) {
    const { body, response } = await pendingSignIn(signIn)
    assert.equal(body.twoFactorRedirect, true)
    assert.equal(body.user, undefined)
    assert.ok(!response.headers.getSetCookie().some((value) => /session_token=[^;]+/.test(value) && !/max-age=0/i.test(value)))
  }
  assert.equal((await sessionsOf()).length, 0)
})

test("the app's code opens the session; a wrong one does not", async () => {
  const { setup } = await turnOn()
  const { cookie } = await pendingSignIn()
  assert.equal((await post("/two-factor/verify-totp", { code: oldCode(setup) }, { cookie })).status, 401)
  const right = await post("/two-factor/verify-totp", { code: appCode(setup) }, { cookie })
  assert.equal(right.status, 200)
  const opened = await auth.api.getSession({ headers: headersOf(cookieFrom(right)) })
  assert.equal(opened?.user.id, userId)
  assert.equal(opened?.user.twoFactorEnabled, true)
})

test("without signing in first, a code opens nothing", async () => {
  const { setup } = await turnOn()
  await db.delete(session)
  const response = await post("/two-factor/verify-totp", { code: appCode(setup) })
  assert.equal(response.status, 401)
  assert.equal((await sessionsOf()).length, 0)
})

test("5 wrong codes end that sign-in, even if the 6th is right", async () => {
  const { setup } = await turnOn()
  const { cookie } = await pendingSignIn()
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await post("/two-factor/verify-totp", { code: oldCode(setup) }, { cookie })).status, 401)
  }
  assert.notEqual((await post("/two-factor/verify-totp", { code: appCode(setup) }, { cookie })).status, 200)
})

test("each backup code works once", async () => {
  const { setup } = await turnOn()
  const [first] = setup.backupCodes
  const one = await pendingSignIn()
  assert.equal((await post("/two-factor/verify-backup-code", { code: first }, { cookie: one.cookie })).status, 200)
  const two = await pendingSignIn()
  assert.equal((await post("/two-factor/verify-backup-code", { code: first }, { cookie: two.cookie })).status, 401)
  assert.equal((await getTwoFactorStatus(deps(), userId)).backupCodesLeft, 9)
})

// ── Changing it ──────────────────────────────────────────────────────────────

test("new backup codes replace the old ones", async () => {
  const { setup } = await turnOn()
  const current = cookieFrom(await post("/two-factor/verify-totp", { code: appCode(setup) }, { cookie: (await pendingSignIn()).cookie }))
  assert.deepEqual(await renewBackupCodes(deps(), { headers: headersOf(current), password: "otra-clave-1" }), {
    ok: false,
    error: "invalid_password",
  })
  const renewed = await renewBackupCodes(deps(), { headers: headersOf(current), password: PASSWORD })
  assert.ok(renewed.ok)
  const pending = await pendingSignIn()
  assert.equal((await post("/two-factor/verify-backup-code", { code: setup.backupCodes[0] }, { cookie: pending.cookie })).status, 401)
  assert.equal((await post("/two-factor/verify-backup-code", { code: renewed.backupCodes[0] }, { cookie: pending.cookie })).status, 200)
})

test("turning it off needs the password; then the password is enough", async () => {
  const { setup } = await turnOn()
  const current = cookieFrom(await post("/two-factor/verify-totp", { code: appCode(setup) }, { cookie: (await pendingSignIn()).cookie }))
  assert.deepEqual(await disableWithPassword(deps(), { headers: headersOf(current), password: "otra-clave-1" }), {
    ok: false,
    error: "invalid_password",
  })
  assert.deepEqual(await disableWithPassword(deps(), { headers: headersOf(current), password: PASSWORD }), { ok: true })
  assert.ok((await pendingSignIn()).body.user)
})

test("removing it for a lost phone closes the sessions and the password is enough again", async () => {
  await turnOn()
  await removeTwoFactor(deps(), userId)
  assert.equal((await sessionsOf()).length, 0)
  assert.equal((await db.select().from(twoFactor)).length, 0)
  assert.ok((await pendingSignIn()).body.user)
  // And it can be turned on again with a new phone.
  await turnOn()
})

test("over HTTP, a session cannot turn it on, off, or read the key", async () => {
  const { setup } = await turnOn()
  const cookie = cookieFrom(await post("/two-factor/verify-totp", { code: appCode(setup) }, { cookie: (await pendingSignIn()).cookie }))
  for (const path of ["/two-factor/enable", "/two-factor/disable", "/two-factor/get-totp-uri", "/two-factor/generate-backup-codes", "/two-factor/send-otp"]) {
    assert.equal((await post(path, { password: PASSWORD }, { cookie })).status, 404, path)
  }
  assert.equal((await getTwoFactorStatus(deps(), userId)).enabled, true)
})

test("each notice of the second step exists in both languages", () => {
  for (const event of ["two_factor_enabled", "two_factor_disabled", "two_factor_removed", "backup_codes_renewed"] as const) {
    const es = buildSecurityEmail({ locale: "es", event, at: new Date(), siteUrl: BASE })
    const en = buildSecurityEmail({ locale: "en", event, at: new Date(), siteUrl: BASE })
    assert.notEqual(es.subject, en.subject)
    assert.equal(es.html.includes("/es/recuperar-contrasena"), event === "two_factor_disabled")
  }
})
