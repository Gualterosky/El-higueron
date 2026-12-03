import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import { eq } from "drizzle-orm"
import { createAuth, DISABLED_AUTH_PATHS, type Auth } from "@/lib/auth/create-auth"
import {
  completePasswordChange,
  generateTemporaryPassword,
  resetPasswordToTemporary,
  validateNewPassword,
} from "@/lib/auth/password-recovery"
import { account, session, user } from "@/lib/db/schema"
import type { db as appDb } from "@/lib/db"
import type { RateLimitEntry } from "@/lib/rate-limit/rules"
import { createTestDb, type TestDb } from "../helpers/test-db"

/**
 * Login and lost passwords, against the real configuration of lib/auth and a
 * Postgres in memory. No email, SMS or Neon is used.
 */

const BASE = "http://localhost:3000"
const EMAIL = "visitante@prueba.test"
const PHONE = "+573001112233"
const PASSWORD = "Clave-inicial-1"
const NEW_PASSWORD = "Clave-nueva-2"

let db: TestDb
let close: () => Promise<void>
let auth: Auth
let userId: string
let rateLimitAnswer: { allowed: boolean; retryAfter: number | null }
let counted: RateLimitEntry[]

const deps = () => ({ auth, db: db as unknown as typeof appDb })

before(async () => {
  ;({ db, close } = await createTestDb())
  auth = createAuth({
    db,
    baseURL: BASE,
    secret: "secreto-solo-para-pruebas-0123456789",
    trustedOrigins: [BASE],
    consumeRateLimit: async (entries) => {
      counted.push(...entries)
      return rateLimitAnswer
    },
  })
})

after(() => close())

beforeEach(async () => {
  rateLimitAnswer = { allowed: true, retryAfter: null }
  counted = []
  await db.delete(user)
  const created = await auth.api.createUser({
    body: { name: "Visitante", email: EMAIL, password: PASSWORD, role: "visitante" as "user" },
  })
  userId = created.user.id
  await db.update(user).set({ phoneNumber: PHONE, emailVerified: true }).where(eq(user.id, userId))
})

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE, ...headers },
      body: JSON.stringify(body),
    }),
  )
}

const signInEmail = (password: string, email = EMAIL) => post("/sign-in/email", { email, password })
const signInPhone = (password: string) =>
  post("/sign-in/phone-number", { phoneNumber: PHONE, password })

function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ")
}

const currentSession = (cookie: string) => auth.api.getSession({ headers: new Headers({ cookie }) })

// ── Sign-in ──────────────────────────────────────────────────────────────────

test("signs in with email and opens a session of that same person", async () => {
  const response = await signInEmail(PASSWORD)
  assert.equal(response.status, 200)
  const open = await currentSession(cookieFrom(response))
  assert.equal(open?.user.id, userId)
  assert.equal(open?.user.role, "visitante")
})

test("signs in with phone and password", async () => {
  const response = await signInPhone(PASSWORD)
  assert.equal(response.status, 200)
  assert.equal((await currentSession(cookieFrom(response)))?.user.id, userId)
})

test("the session cookie cannot be read by scripts of the page", async () => {
  const cookies = (await signInEmail(PASSWORD)).headers.getSetCookie()
  const sessionCookie = cookies.find((value) => value.includes("session_token"))
  assert.match(sessionCookie ?? "", /HttpOnly/i)
  assert.match(sessionCookie ?? "", /SameSite=Lax/i)
})

test("a wrong password and an unknown email get the same answer", async () => {
  const wrong = await signInEmail("otra-clave-cualquiera")
  const unknown = await signInEmail(PASSWORD, "nadie@prueba.test")
  assert.equal(wrong.status, 401)
  assert.equal(unknown.status, 401)
  assert.deepEqual(await wrong.json(), await unknown.json())
  assert.equal((await db.select().from(session)).length, 0)
})

test("text that tries to change the query does not sign anybody in", async () => {
  for (const attack of [`' OR '1'='1`, `${EMAIL}' --`, `"; DROP TABLE "user"; --`]) {
    const response = await signInEmail(attack, attack)
    assert.ok(response.status >= 400)
  }
  assert.equal((await db.select().from(user)).length, 1)
})

test("a blocked account cannot sign in", async () => {
  await db.update(user).set({ banned: true }).where(eq(user.id, userId))
  const response = await signInEmail(PASSWORD)
  assert.equal(response.status, 403)
  assert.equal((await db.select().from(session)).length, 0)
})

test("an invented cookie opens no session", async () => {
  assert.equal(await currentSession("better-auth.session_token=inventado.firma"), null)
})

test("an expired session stops working", async () => {
  const cookie = cookieFrom(await signInEmail(PASSWORD))
  await db.update(session).set({ expiresAt: new Date(Date.now() - 1000) })
  assert.equal(await currentSession(cookie), null)
})

test("signing out closes the session", async () => {
  const cookie = cookieFrom(await signInEmail(PASSWORD))
  assert.equal((await post("/sign-out", {}, { cookie })).status, 200)
  assert.equal(await currentSession(cookie), null)
})

test("a request from another site is rejected", async () => {
  const cookie = cookieFrom(await signInEmail(PASSWORD))
  const response = await post("/sign-out", {}, { cookie, origin: "https://sitio-falso.example" })
  assert.equal(response.status, 403)
  assert.equal((await currentSession(cookie))?.user.id, userId)
})

test("too many attempts are blocked", async () => {
  const limited = createAuth({
    db,
    baseURL: BASE,
    secret: "secreto-solo-para-pruebas-0123456789",
    trustedOrigins: [BASE],
    consumeRateLimit: async (entries) => {
      counted.push(...entries)
      return { allowed: false, retryAfter: 60 }
    },
  })
  // Better Auth only counts in production.
  const context = await limited.$context
  context.rateLimit.enabled = true
  const response = await limited.handler(
    new Request(`${BASE}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE, "x-forwarded-for": "203.0.113.7" },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    }),
  )
  assert.equal(response.status, 429)
  assert.equal(counted[0]?.max, 20)
  assert.ok(!counted[0]?.key.includes("203.0.113.7"), "the IP is never stored as it is")
})

// ── Closed endpoints ─────────────────────────────────────────────────────────

test("the endpoints the site does not use answer 404", async () => {
  for (const path of DISABLED_AUTH_PATHS) {
    assert.equal((await post(path, {})).status, 404, path)
  }
})

test("nobody can open an account outside the form or choose a role", async () => {
  const body = { name: "X", email: "x@prueba.test", password: PASSWORD, role: "administrador" }
  for (const path of ["/sign-up/email", "/sign-up/email/", "//sign-up/email", "/sign-up%2Femail"]) {
    assert.notEqual((await post(path, body)).status, 200, path)
  }
  assert.equal((await db.select().from(user)).length, 1)
})

test("a visitor cannot use the administration endpoints", async () => {
  const cookie = cookieFrom(await signInEmail(PASSWORD))
  for (const path of ["/admin/list-users", "/admin/set-role", "/admin/impersonate-user"]) {
    const response = await post(path, { userId, role: "administrador" }, { cookie })
    assert.equal(response.status, 404, path)
  }
  const [row] = await db.select().from(user)
  assert.equal(row.role, "visitante")
})

// ── Lost password: an administrator gives a temporary one ────────────────────

test("every temporary password is different and hard to guess", () => {
  const many = new Set(Array.from({ length: 500 }, generateTemporaryPassword))
  assert.equal(many.size, 500)
  for (const value of many) assert.match(value, /^([a-km-zA-HJ-NP-Z2-9]{4}-){3}[a-km-zA-HJ-NP-Z2-9]{4}$/)
})

test("recovering a lost password, from start to end", async () => {
  const oldCookie = cookieFrom(await signInEmail(PASSWORD))

  const reset = await resetPasswordToTemporary(deps(), userId)
  assert.ok(reset.ok)

  // The old password and the sessions opened with it stop working.
  assert.equal((await signInEmail(PASSWORD)).status, 401)
  assert.equal(await currentSession(oldCookie), null)

  // The temporary one signs in, with email and with phone, and must be changed.
  assert.equal((await signInPhone(reset.temporaryPassword)).status, 200)
  const signedIn = await signInEmail(reset.temporaryPassword)
  assert.equal(signedIn.status, 200)
  const cookie = cookieFrom(signedIn)
  assert.equal((await currentSession(cookie))?.user.mustChangePassword, true)

  const error = await completePasswordChange(deps(), {
    userId,
    currentPassword: reset.temporaryPassword,
    newPassword: NEW_PASSWORD,
    headers: new Headers({ cookie }),
  })
  assert.equal(error, null)

  assert.equal((await signInEmail(reset.temporaryPassword)).status, 401)
  const final = await signInEmail(NEW_PASSWORD)
  assert.equal(final.status, 200)
  assert.equal((await currentSession(cookieFrom(final)))?.user.mustChangePassword, false)
})

test("the temporary password is stored only as a hash", async () => {
  const reset = await resetPasswordToTemporary(deps(), userId)
  assert.ok(reset.ok)
  const rows = JSON.stringify([await db.select().from(account), await db.select().from(user)])
  assert.ok(!rows.includes(reset.temporaryPassword))
})

test("resetting twice leaves only the last password working", async () => {
  const first = await resetPasswordToTemporary(deps(), userId)
  const second = await resetPasswordToTemporary(deps(), userId)
  assert.ok(first.ok && second.ok)
  assert.equal((await signInEmail(first.temporaryPassword)).status, 401)
  assert.equal((await signInEmail(second.temporaryPassword)).status, 200)
})

test("resetting one account does not touch another", async () => {
  await auth.api.createUser({
    body: {
      name: "Otra",
      email: "otra@prueba.test",
      password: PASSWORD,
      role: "visitante" as "user",
      data: { emailVerified: true },
    },
  })
  const otherCookie = cookieFrom(await signInEmail(PASSWORD, "otra@prueba.test"))
  await resetPasswordToTemporary(deps(), userId)
  assert.equal((await currentSession(otherCookie))?.user.email, "otra@prueba.test")
  assert.equal((await signInEmail(PASSWORD, "otra@prueba.test")).status, 200)
})

test("an account without a password gets one", async () => {
  await db.delete(account)
  const reset = await resetPasswordToTemporary(deps(), userId)
  assert.ok(reset.ok)
  assert.equal((await signInEmail(reset.temporaryPassword)).status, 200)
})

test("an administrator or an unknown account cannot be reset from the panel", async () => {
  await db.update(user).set({ role: "administrador" }).where(eq(user.id, userId))
  assert.deepEqual(await resetPasswordToTemporary(deps(), userId), { ok: false, error: "reset_failed" })
  assert.deepEqual(await resetPasswordToTemporary(deps(), "no-existe"), { ok: false, error: "reset_failed" })
  assert.equal((await signInEmail(PASSWORD)).status, 200)
})

test("a blocked account stays blocked after a reset", async () => {
  await db.update(user).set({ banned: true }).where(eq(user.id, userId))
  const reset = await resetPasswordToTemporary(deps(), userId)
  assert.ok(reset.ok)
  assert.equal((await signInEmail(reset.temporaryPassword)).status, 403)
})

// ── Changing the password ────────────────────────────────────────────────────

test("the wrong current password changes nothing", async () => {
  await db.update(user).set({ mustChangePassword: true }).where(eq(user.id, userId))
  const cookie = cookieFrom(await signInEmail(PASSWORD))
  const error = await completePasswordChange(deps(), {
    userId,
    currentPassword: "no-es-la-clave",
    newPassword: NEW_PASSWORD,
    headers: new Headers({ cookie }),
  })
  assert.equal(error, "invalid_current")
  assert.equal((await signInEmail(PASSWORD)).status, 200)
  const [row] = await db.select().from(user)
  assert.equal(row.mustChangePassword, true)
})

test("without a session the password cannot be changed", async () => {
  const error = await completePasswordChange(deps(), {
    userId,
    currentPassword: PASSWORD,
    newPassword: NEW_PASSWORD,
    headers: new Headers(),
  })
  assert.equal(error, "invalid_current")
  assert.equal((await signInEmail(PASSWORD)).status, 200)
})

test("changing the password closes the other devices", async () => {
  const otherDevice = cookieFrom(await signInEmail(PASSWORD))
  const thisDevice = cookieFrom(await signInEmail(PASSWORD))
  const error = await completePasswordChange(deps(), {
    userId,
    currentPassword: PASSWORD,
    newPassword: NEW_PASSWORD,
    headers: new Headers({ cookie: thisDevice }),
  })
  assert.equal(error, null)
  assert.equal(await currentSession(otherDevice), null)
})

test("rules of a new password", () => {
  const check = (currentPassword: unknown, newPassword: unknown) =>
    validateNewPassword({ currentPassword, newPassword })
  assert.equal(check("a", "1234567"), "too_short")
  assert.equal(check("a", 12345678), "too_short")
  assert.equal(check(undefined, "12345678"), "too_short")
  assert.equal(check("a", "x".repeat(129)), "too_long")
  assert.equal(check("12345678", "12345678"), "same_password")
  assert.equal(check("a", "12345678"), null)
})
