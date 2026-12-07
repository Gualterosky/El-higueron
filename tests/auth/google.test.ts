import "../helpers/env"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, beforeEach, test } from "node:test"
import { eq } from "drizzle-orm"
import { createAuth, type Auth } from "@/lib/auth/create-auth"
import {
  GOOGLE_CONSENT_COOKIE,
  GOOGLE_ERRORS,
  googleCredentialsFrom,
  hasPassword,
  hasPendingGoogleConsent,
} from "@/lib/auth/google-sign-in"
import { setPassword } from "@/lib/auth/password-recovery"
import { account, privacyConsent, session, user } from "@/lib/db/schema"
import type { db as appDb } from "@/lib/db"
import { PRIVACY_POLICY_VERSION } from "@/lib/privacy/policy"
import { createTestDb, type TestDb } from "../helpers/test-db"

/**
 * Sign-in with Google (system_architecture.md, section 34), against the real
 * configuration of lib/auth and a Postgres in memory. Google is not called: the
 * token endpoint is replaced and answers with the profile chosen by each test.
 */

const BASE = "http://localhost:3000"
const EMAIL = "ana@gmail.test"
const PASSWORD = "Clave-inicial-1"
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"

let db: TestDb
let close: () => Promise<void>
let auth: Auth
let realFetch: typeof fetch
/** What "Google" answers on the next sign-in. */
let profile: { sub: string; email: string; email_verified: boolean; name: string; picture?: string }

const deps = () => ({ db: db as unknown as typeof appDb })

function unsignedJwt(payload: object): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")
  return `${part({ alg: "RS256", typ: "JWT" })}.${part(payload)}.firma`
}

before(async () => {
  ;({ db, close } = await createTestDb())
  auth = createAuth({
    db,
    baseURL: BASE,
    secret: "secreto-solo-para-pruebas-0123456789",
    trustedOrigins: [BASE],
    consumeRateLimit: async () => ({ allowed: true, retryAfter: null }),
    google: { clientId: "cliente-de-prueba", clientSecret: "secreto-de-prueba" },
  })
  realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith(TOKEN_ENDPOINT)) {
      return Response.json({
        access_token: "token-de-acceso",
        refresh_token: "token-de-refresco",
        id_token: unsignedJwt({ iss: "https://accounts.google.com", aud: "cliente-de-prueba", ...profile }),
        token_type: "Bearer",
        expires_in: 3600,
      })
    }
    return realFetch(input, init)
  }) as typeof fetch
})

after(async () => {
  globalThis.fetch = realFetch
  await close()
})

beforeEach(async () => {
  await db.delete(user)
  await db.delete(privacyConsent)
  profile = {
    sub: "google-123",
    email: EMAIL,
    email_verified: true,
    name: "Ana Google",
    picture: "https://lh3.googleusercontent.com/foto",
  }
})

function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ")
}

/** A consent like the one startGoogleSignUp records. */
async function recordConsent(acceptedAt = new Date()): Promise<string> {
  const id = randomUUID()
  await db.insert(privacyConsent).values({
    id: randomUUID(),
    subjectType: "registro",
    subjectId: id,
    purpose: "data_processing",
    policyVersion: PRIVACY_POLICY_VERSION,
    acceptedAt,
  })
  return id
}

/** The whole trip: the button, Google, and the answer of Google. */
async function signInWithGoogle(options: { register?: boolean; consentId?: string } = {}) {
  const start = await auth.handler(
    new Request(`${BASE}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "/es/cuenta",
        errorCallbackURL: options.register ? "/es/registro" : "/es/login",
        requestSignUp: options.register === true,
      }),
    }),
  )
  assert.equal(start.status, 200, "the button gets the address of Google")
  const { url } = (await start.json()) as { url: string }
  const google = new URL(url)
  assert.equal(google.origin, "https://accounts.google.com")
  assert.equal(google.searchParams.get("prompt"), "select_account")
  const state = google.searchParams.get("state")

  const cookie = [cookieFrom(start), options.consentId ? `${GOOGLE_CONSENT_COOKIE}=${options.consentId}` : ""]
    .filter(Boolean)
    .join("; ")
  const callback = await auth.handler(
    new Request(`${BASE}/api/auth/callback/google?code=codigo&state=${state}`, { headers: { cookie } }),
  )
  const location = callback.headers.get("location") ?? ""
  return {
    location,
    error: new URL(location, BASE).searchParams.get("error"),
    cookie: cookieFrom(callback),
  }
}

const currentSession = (cookie: string) => auth.api.getSession({ headers: new Headers({ cookie }) })

async function createVisitor(input: { email?: string; emailVerified: boolean; role?: string }) {
  const created = await auth.api.createUser({
    body: {
      name: "Ana",
      email: input.email ?? EMAIL,
      password: PASSWORD,
      role: (input.role ?? "visitante") as "user",
      data: { emailVerified: input.emailVerified },
    },
  })
  return created.user.id
}

async function googleAccountsOf(userId: string) {
  return db
    .select()
    .from(account)
    .where(eq(account.userId, userId))
    .then((rows) => rows.filter((row) => row.providerId === "google"))
}

// ── Configuration ────────────────────────────────────────────────────────────

test("Google is on only with both variables", () => {
  assert.equal(googleCredentialsFrom({}), null)
  assert.equal(googleCredentialsFrom({ GOOGLE_LOGIN_CLIENT_ID: "id" }), null)
  assert.equal(googleCredentialsFrom({ GOOGLE_LOGIN_CLIENT_ID: " ", GOOGLE_LOGIN_CLIENT_SECRET: "s" }), null)
  assert.deepEqual(googleCredentialsFrom({ GOOGLE_LOGIN_CLIENT_ID: "id", GOOGLE_LOGIN_CLIENT_SECRET: "s" }), {
    clientId: "id",
    clientSecret: "s",
  })
})

test("without credentials there is no Google", async () => {
  const withoutGoogle = createAuth({
    db,
    baseURL: BASE,
    secret: "secreto-solo-para-pruebas-0123456789",
    trustedOrigins: [BASE],
    consumeRateLimit: async () => ({ allowed: true, retryAfter: null }),
  })
  const response = await withoutGoogle.handler(
    new Request(`${BASE}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify({ provider: "google", callbackURL: "/es/cuenta" }),
    }),
  )
  assert.ok(response.status >= 400)
})

test("tokens sent by the browser (One Tap) are refused", async () => {
  const response = await auth.handler(
    new Request(`${BASE}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify({
        provider: "google",
        idToken: { token: unsignedJwt({ ...profile, aud: "cliente-de-prueba" }) },
      }),
    }),
  )
  assert.ok(response.status >= 400)
  assert.equal((await db.select().from(user)).length, 0)
})

// ── New accounts ─────────────────────────────────────────────────────────────

test("registration with consent creates a verified visitor and keeps no tokens or photo", async () => {
  const consentId = await recordConsent()
  const result = await signInWithGoogle({ register: true, consentId })
  assert.equal(result.error, null)
  assert.equal(result.location, "/es/cuenta")

  const current = await currentSession(result.cookie)
  assert.equal(current?.user.email, EMAIL)
  assert.equal(current?.user.role, "visitante")
  assert.equal(current?.user.emailVerified, true)
  assert.equal(current?.user.image ?? null, null)

  const [linked] = await googleAccountsOf(current!.user.id)
  assert.equal(linked.accountId, "google-123")
  assert.equal(linked.accessToken, null)
  assert.equal(linked.refreshToken, null)
  assert.equal(linked.idToken, null)

  // The consent now points to the account, as with the email code.
  const [consent] = await db.select().from(privacyConsent)
  assert.equal(consent.subjectId, current!.user.id)
  assert.equal(await hasPassword(deps(), current!.user.id), false)
})

test("the login button never creates accounts", async () => {
  const consentId = await recordConsent()
  const result = await signInWithGoogle({ consentId })
  assert.equal(result.error, "signup_disabled")
  assert.equal((await db.select().from(user)).length, 0)
})

test("registration without the consent cookie creates nothing", async () => {
  const result = await signInWithGoogle({ register: true })
  assert.equal(result.error, GOOGLE_ERRORS.consent)
  assert.match(result.location, /^\/es\/registro\?/)
  assert.equal((await db.select().from(user)).length, 0)
})

test("a consent that is old, made up or already used is not enough", async () => {
  const old = await recordConsent(new Date(Date.now() - 11 * 60 * 1000))
  assert.equal((await signInWithGoogle({ register: true, consentId: old })).error, GOOGLE_ERRORS.consent)
  assert.equal((await signInWithGoogle({ register: true, consentId: randomUUID() })).error, GOOGLE_ERRORS.consent)
  assert.equal(await hasPendingGoogleConsent(deps(), "no-es-un-uuid"), false)

  const consentId = await recordConsent()
  assert.equal((await signInWithGoogle({ register: true, consentId })).error, null)
  profile = { ...profile, sub: "google-456", email: "otra@gmail.test" }
  assert.equal((await signInWithGoogle({ register: true, consentId })).error, GOOGLE_ERRORS.consent)
  assert.equal((await db.select().from(user)).length, 1)
})

test("an email that Google did not confirm creates nothing", async () => {
  profile = { ...profile, email_verified: false }
  const result = await signInWithGoogle({ register: true, consentId: await recordConsent() })
  assert.equal(result.error, GOOGLE_ERRORS.emailNotVerified)
  assert.equal((await db.select().from(user)).length, 0)
})

// ── Existing accounts ────────────────────────────────────────────────────────

test("a verified visitor signs in to the same account, and the password still works", async () => {
  const userId = await createVisitor({ emailVerified: true })
  const result = await signInWithGoogle()
  assert.equal(result.error, null)
  assert.equal((await currentSession(result.cookie))?.user.id, userId)
  assert.equal((await googleAccountsOf(userId)).length, 1)
  assert.equal(await hasPassword(deps(), userId), true)

  // The second time it uses the same link.
  const again = await signInWithGoogle()
  assert.equal(again.error, null)
  assert.equal((await googleAccountsOf(userId)).length, 1)
})

test("an account that never verified its email is not given to Google", async () => {
  // Someone could have opened it with another person's email and a password of theirs.
  const userId = await createVisitor({ emailVerified: false })
  const result = await signInWithGoogle({ register: true, consentId: await recordConsent() })
  assert.equal(result.error, "account_not_linked")
  assert.equal((await googleAccountsOf(userId)).length, 0)
  assert.equal((await db.select().from(session).where(eq(session.userId, userId))).length, 0)
})

for (const role of ["administrador", "staff"]) {
  test(`a ${role} account cannot use Google (it would skip the second step)`, async () => {
    const userId = await createVisitor({ emailVerified: true, role })
    const result = await signInWithGoogle()
    assert.equal(result.error, GOOGLE_ERRORS.team)
    assert.equal((await googleAccountsOf(userId)).length, 0)
    assert.equal((await db.select().from(session).where(eq(session.userId, userId))).length, 0)
  })
}

test("a visitor who joins the team stops entering with Google", async () => {
  const userId = await createVisitor({ emailVerified: true })
  assert.equal((await signInWithGoogle()).error, null)
  await db.delete(session)
  await db.update(user).set({ role: "staff" }).where(eq(user.id, userId))

  assert.equal((await signInWithGoogle()).error, GOOGLE_ERRORS.team)
  assert.equal((await db.select().from(session).where(eq(session.userId, userId))).length, 0)
})

test("a blocked account cannot enter with Google", async () => {
  const userId = await createVisitor({ emailVerified: true })
  await db.update(user).set({ banned: true }).where(eq(user.id, userId))
  assert.equal((await signInWithGoogle()).error, "BANNED_USER")
})

test("an account opened with Google gets a password with the recovery code", async () => {
  const result = await signInWithGoogle({ register: true, consentId: await recordConsent() })
  const userId = (await currentSession(result.cookie))!.user.id
  assert.equal(await hasPassword(deps(), userId), false)
  await setPassword({ auth }, userId, "Clave-nueva-2")
  assert.equal(await hasPassword(deps(), userId), true)
})
