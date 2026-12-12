import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import { eq } from "drizzle-orm"
import { createAuth, type Auth } from "@/lib/auth/create-auth"
import { createVisitorAccount } from "@/lib/auth/email-verification"
import { checkAccountPassword } from "@/lib/auth/password-recovery"
import { closePhoneRequest, createPhoneRequest, expirePendingPhoneRequests, findPhoneRequest } from "@/lib/auth/phone-codes"
import {
  applyVerifiedRequest,
  findPhoneRecoveryAccount,
  recoverPasswordByPhone,
  registerPhoneAccount,
  releaseUnprovedPhone,
} from "@/lib/auth/phone-verification"
import type { db as appDb } from "@/lib/db"
import { account, boulderPost, securityAlert, campingPost, climbPost, contact, phoneVerification, privacyConsent, session, user } from "@/lib/db/schema"
import { buildPostEmails, buildReplyEmails, buildReservationEmails } from "@/lib/email/templates"
import { buildSecurityEmail } from "@/lib/email/security-template"
import {
  countUnreadSecurityAlerts,
  deleteOldSecurityAlerts,
  listSecurityAlerts,
  markSecurityAlertsRead,
} from "@/lib/auth/security-alerts"
import { deleteOrphanMedia, orphanTagsToCheck } from "@/lib/media/orphan-cleanup"
import { buildSignedUpload, signUploadParams } from "@/lib/media/upload-signature"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Fixes of the security review of 2026-12-12 (system_architecture.md section 37). */

const BASE = "http://localhost:3000"
const PHONE = "+573001112233"
const PASSWORD = "Clave-inicial-1"

let db: TestDb
let close: () => Promise<void>
let auth: Auth
/** Counts like the real limiter: per key, never reset during a test. */
const counts = new Map<string, number>()
const deps = () => ({ auth, db: db as unknown as typeof appDb })

before(async () => {
  ;({ db, close } = await createTestDb())
  auth = createAuth({
    db,
    baseURL: BASE,
    secret: "secreto-solo-para-pruebas-0123456789",
    trustedOrigins: [BASE],
    consumeRateLimit: async (entries) => {
      let allowed = true
      for (const { key, max } of entries) {
        const total = (counts.get(key) ?? 0) + 1
        counts.set(key, total)
        if (total > max) allowed = false
      }
      return { allowed, retryAfter: allowed ? null : 60 }
    },
  })
})
after(() => close())

beforeEach(async () => {
  counts.clear()
  await db.delete(securityAlert)
  await db.delete(phoneVerification)
  await db.delete(contact)
  await db.delete(privacyConsent)
  await db.delete(session)
  await db.delete(account)
  await db.delete(user)
})

const signIn = (email: string, password: string, ip: string) =>
  auth.handler(
    new Request(`${BASE}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE, "x-forwarded-for": ip },
      body: JSON.stringify({ email, password }),
    }),
  )

// ── Guessing a password from many connections ────────────────────────────────

test("one account cannot be tried more than 10 times, even from different IPs", async () => {
  await createVisitorAccount(auth, { name: "Ana", email: "ana@prueba.test", password: PASSWORD, emailVerified: true })
  for (let i = 0; i < 10; i += 1) {
    const response = await signIn("ana@prueba.test", "equivocada-123", `10.0.0.${i}`)
    assert.equal(response.status, 401, `try ${i + 1} is answered normally`)
  }
  // New IP every time: the limit by IP of Better Auth would never notice.
  const blocked = await signIn("ana@prueba.test", PASSWORD, "10.0.1.1")
  assert.equal(blocked.status, 429)
  // The same person with another email is not affected.
  await createVisitorAccount(auth, { name: "Beto", email: "beto@prueba.test", password: PASSWORD, emailVerified: true })
  assert.equal((await signIn("beto@prueba.test", PASSWORD, "10.0.1.1")).status, 200)
})

test("a locked account leaves one alert for the administrators, not one per attempt", async () => {
  const id = await createVisitorAccount(auth, { name: "Ana", email: "ana@prueba.test", password: PASSWORD, emailVerified: true })
  for (let i = 0; i < 10; i += 1) await signIn("ana@prueba.test", "equivocada-123", `10.0.0.${i}`)
  assert.equal(await countUnreadSecurityAlerts(db as unknown as typeof appDb), 0, "not locked yet")

  for (let i = 0; i < 4; i += 1) assert.equal((await signIn("ana@prueba.test", "equivocada-123", "10.0.2.1")).status, 429)
  const alerts = await listSecurityAlerts(db as unknown as typeof appDb)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].userEmail, "ana@prueba.test")
  assert.equal(alerts[0].kind, "account_locked")
  assert.equal(alerts[0].readAt, null)

  // A name that is nobody's leaves nothing: anyone can type anything.
  for (let i = 0; i < 12; i += 1) await signIn("nadie@prueba.test", "x-equivocada-1", "10.0.3.1")
  assert.equal((await listSecurityAlerts(db as unknown as typeof appDb)).length, 1)

  await markSecurityAlertsRead(db as unknown as typeof appDb, alerts[0].id)
  assert.equal(await countUnreadSecurityAlerts(db as unknown as typeof appDb), 0)
  assert.equal((await db.select().from(user).where(eq(user.id, id))).length, 1)

  // Old alerts go away.
  await deleteOldSecurityAlerts(db as unknown as typeof appDb, new Date(Date.now() + 91 * 24 * 3600 * 1000))
  assert.equal((await listSecurityAlerts(db as unknown as typeof appDb)).length, 0)
})

test("the email is counted the same in capitals and with spaces", async () => {
  for (let i = 0; i < 10; i += 1) await signIn(i % 2 ? "ANA@prueba.test " : "ana@prueba.test", "x-equivocada-1", "10.0.0.1")
  assert.equal((await signIn("Ana@Prueba.test", "x-equivocada-1", "10.0.0.2")).status, 429)
})

// ── The team cannot be recovered by phone ────────────────────────────────────

async function accountWithVerifiedPhone(role: "visitante" | "staff" | "administrador", email: string) {
  const id = await createVisitorAccount(auth, { name: role, email, password: PASSWORD, emailVerified: true })
  await db.update(user).set({ role, phoneNumber: PHONE, phoneNumberVerified: true }).where(eq(user.id, id))
  return id
}

test("only a visitor can recover the password by phone", async () => {
  for (const role of ["staff", "administrador"] as const) {
    await db.delete(user)
    await accountWithVerifiedPhone(role, `${role}@prueba.test`)
    assert.equal(await findPhoneRecoveryAccount(deps(), PHONE), null, role)
  }
  await db.delete(user)
  const visitor = await accountWithVerifiedPhone("visitante", "visitante@prueba.test")
  assert.deepEqual(await findPhoneRecoveryAccount(deps(), PHONE), { id: visitor })
})

test("a recovery request on a team account cannot be approved nor spent", async () => {
  const staff = await accountWithVerifiedPhone("staff", "staff@prueba.test")
  const created = await createPhoneRequest(deps(), { purpose: "recuperar", phone: PHONE, userId: staff })
  assert.ok(created.ok)
  const row = await findPhoneRequest(deps(), created.id)
  assert.deepEqual(await applyVerifiedRequest(deps(), row!), { ok: false, error: "gone" })
  // Even if a row were marked verified by hand, the password is not given.
  await db.update(phoneVerification).set({ status: "verified", reviewedAt: new Date() }).where(eq(phoneVerification.id, created.id))
  assert.deepEqual(
    await recoverPasswordByPhone(deps(), { phone: PHONE, code: created.code, newPassword: "Tomada-por-otro-1" }),
    { ok: false, error: "invalid_code" },
  )
  assert.equal(await checkAccountPassword(deps(), staff, PASSWORD), "ok")
})

test("the notice of an approved recovery goes out in both languages and offers a new password", () => {
  for (const locale of ["es", "en"] as const) {
    const email = buildSecurityEmail({ locale, event: "phone_recovery_approved", at: new Date(), siteUrl: "https://elhigueron.xyz" })
    assert.ok(email.html.includes(`/${locale}/recuperar-contrasena`))
  }
})

// ── Taking a phone before its owner ──────────────────────────────────────────

async function squatter() {
  const result = await registerPhoneAccount(deps(), { name: "Intruso", phone: PHONE, password: PASSWORD })
  assert.ok(result.ok)
  const [request] = await db.select().from(phoneVerification).where(eq(phoneVerification.userId, result.userId))
  return { userId: result.userId, request }
}

test("a phone typed by someone else is released when the team says it is not theirs", async () => {
  const { userId, request } = await squatter()
  // Before: the real owner cannot register it.
  assert.deepEqual(await registerPhoneAccount(deps(), { name: "Dueña", phone: PHONE, password: PASSWORD }), { ok: false, error: "pending" })

  assert.equal(await closePhoneRequest(deps(), request.id, { status: "rejected", reviewerId: userId, reason: "other_number", note: null }), true)
  assert.equal(await releaseUnprovedPhone(deps(), request), true)

  const [intruder] = await db.select().from(user).where(eq(user.id, userId))
  assert.equal(intruder.phoneNumber, null)
  const owner = await registerPhoneAccount(deps(), { name: "Dueña", phone: PHONE, password: PASSWORD })
  assert.equal(owner.ok, true)
})

test("a request that nobody answers in a week is closed and its phone is released", async () => {
  const { userId, request } = await squatter()
  const sixDays = new Date(request.createdAt.getTime() + 6 * 24 * 3600 * 1000)
  assert.equal((await expirePendingPhoneRequests(deps(), sixDays)).length, 0)

  const eightDays = new Date(request.createdAt.getTime() + 8 * 24 * 3600 * 1000)
  const expired = await expirePendingPhoneRequests(deps(), eightDays)
  assert.equal(expired.length, 1)
  const closed = (await findPhoneRequest(deps(), request.id))!
  assert.equal(closed.status, "rejected")
  assert.equal(closed.reviewedBy, null)
  assert.equal(closed.note, "expired")

  assert.equal(await releaseUnprovedPhone(deps(), expired[0]), true)
  assert.equal((await db.select().from(user).where(eq(user.id, userId)))[0].phoneNumber, null)
  assert.equal((await expirePendingPhoneRequests(deps(), eightDays)).length, 0)
})

test("a phone is not released for a verified account, a team account or another purpose", async () => {
  const { userId, request } = await squatter()
  await db.update(user).set({ phoneNumberVerified: true }).where(eq(user.id, userId))
  assert.equal(await releaseUnprovedPhone(deps(), request), false)

  await db.update(user).set({ phoneNumberVerified: false, role: "staff" }).where(eq(user.id, userId))
  assert.equal(await releaseUnprovedPhone(deps(), request), false)

  await db.update(user).set({ role: "visitante" }).where(eq(user.id, userId))
  assert.equal(await releaseUnprovedPhone(deps(), { ...request, purpose: "perfil" }), false)
  assert.equal((await db.select().from(user).where(eq(user.id, userId)))[0].phoneNumber, PHONE)
})

// ── Password to change how the account is opened ─────────────────────────────

test("checkAccountPassword tells right, wrong and no password", async () => {
  const id = await createVisitorAccount(auth, { name: "Ana", email: "ana@prueba.test", password: PASSWORD, emailVerified: true })
  assert.equal(await checkAccountPassword(deps(), id, PASSWORD), "ok")
  assert.equal(await checkAccountPassword(deps(), id, "otra-clave-1234"), "invalid")
  assert.equal(await checkAccountPassword(deps(), id, ""), "invalid")
  assert.equal(await checkAccountPassword(deps(), id, undefined), "invalid")
  await db.delete(account).where(eq(account.userId, id))
  assert.equal(await checkAccountPassword(deps(), id, PASSWORD), "no_password")
})

// ── Emails to addresses nobody proved ────────────────────────────────────────

const HOSTILE = "Pulsa https://estafa.example/ya para reclamar tu premio"
const HOSTILE_NAME = "Soporte Banco"

test("the copy of a post does not repeat the name, the text or the links of the sender", () => {
  for (const kind of ["incident", "review", "tip", "question", "plan"] as const) {
    for (const locale of ["es", "en"] as const) {
      const { visitor, admin } = buildPostEmails({
        locale, siteUrl: "https://elhigueron.xyz", kind, sectionLabel: "Muro", sectionPath: "/muro", adminPath: "/admin/publicaciones",
        authorName: HOSTILE_NAME, contactInfo: "victima@example.com", comment: HOSTILE,
        socialMediaUrl: "https://estafa.example/video", mediaUrls: ["https://res.cloudinary.com/x/y.jpg"],
        details: [{ label: "Lugar", value: HOSTILE }],
      })
      assert.ok(!visitor.html.includes("estafa.example"), `${kind} ${locale}`)
      assert.ok(!visitor.html.includes(HOSTILE_NAME) && !visitor.subject.includes(HOSTILE_NAME))
      assert.ok(!visitor.html.includes("Pulsa"))
      // The team still sees everything.
      assert.ok(admin.html.includes("estafa.example"))
    }
  }
})

test("the reply emails keep the text of the replier away from the replier's inbox", () => {
  const emails = buildReplyEmails({
    locale: "es", siteUrl: "https://elhigueron.xyz", sectionLabel: "Muro", sectionPath: "/muro", adminPath: "/admin/publicaciones",
    original: { authorName: "Ana", excerpt: "Hola", categoryLabel: null },
    replierName: HOSTILE_NAME, replierContact: "victima@example.com", reply: HOSTILE,
  })
  assert.ok(!emails.replier.html.includes("estafa.example") && !emails.replier.html.includes(HOSTILE_NAME))
  assert.ok(emails.admin.html.includes("estafa.example"))
  // The author of the post only gets it from sendReplyApprovedNotification, after the team approves.
  assert.ok(emails.postAuthor.html.includes("estafa.example"))
})

test("the confirmation of a reservation does not repeat the name or the notes", () => {
  const totals = { entryTotal: 1, tentTotal: null, comboTotal: 0, total: 1, tentPriceKnown: true } as never
  const { customer, admin } = buildReservationEmails({
    locale: "es", siteUrl: "https://elhigueron.xyz", name: HOSTILE_NAME, email: "victima@example.com", phone: null,
    people: 1, arrivalDate: "2027-01-10", departureDate: "2027-01-11", nights: 1, tents: 0,
    entryPricePerPersonNight: 1, tentPricePerNight: null, notes: HOSTILE, totals,
  })
  assert.ok(customer && !customer.html.includes("estafa.example") && !customer.html.includes(HOSTILE_NAME))
  assert.ok(admin.html.includes("estafa.example") && admin.html.includes(HOSTILE_NAME))
})

test("an existing account gets a notice instead of a code, in both languages", () => {
  for (const locale of ["es", "en"] as const) {
    const email = buildSecurityEmail({ locale, event: "email_in_use", at: new Date(), siteUrl: "https://elhigueron.xyz" })
    assert.ok(email.html.includes(`/${locale}/login`))
    assert.ok(!email.html.includes("recuperar-contrasena"))
  }
})

// ── Signed uploads ───────────────────────────────────────────────────────────

test("signUploadParams matches the example of the Cloudinary documentation", () => {
  assert.equal(
    signUploadParams({ eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: 1315060510 }, "abcd"),
    "bfd09f95f331f558cbd1320e67aa8d488770583e",
  )
})

test("an upload is signed only when the server has the key and the secret", () => {
  const env = {
    NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: "nube",
    NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET: "preset",
    CLOUDINARY_API_KEY: "123",
    CLOUDINARY_API_SECRET: "secreto",
  } as unknown as NodeJS.ProcessEnv
  const signed = buildSignedUpload(env, 1_700_000_000_000)!
  assert.equal(signed.timestamp, 1_700_000_000)
  assert.equal(
    signed.signature,
    signUploadParams({ allowed_formats: signed.allowedFormats, tags: "sin-publicar-2023-11-14", timestamp: 1_700_000_000, upload_preset: "preset" }, "secreto"),
  )
  assert.ok(!JSON.stringify(signed).includes("secreto"))
  assert.equal(buildSignedUpload({ ...env, CLOUDINARY_API_SECRET: "" } as unknown as NodeJS.ProcessEnv), null)
})

// ── Better Auth routes that the site does not use ────────────────────────────

const callAuth = (method: string, path: string) =>
  auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method,
      headers: { origin: BASE, "content-type": "application/json" },
      body: method === "POST" ? "{}" : undefined,
      redirect: "manual",
    }),
  )

test("the Better Auth routes that the site never calls answer 404; the ones it uses do not", async () => {
  for (const [method, path] of [
    ["POST", "/update-session"],
    ["GET", "/list-accounts"],
    ["GET", "/account-info"],
    ["POST", "/get-access-token"],
    ["POST", "/refresh-token"],
    ["GET", "/reset-password/cualquier-token?callbackURL=http://localhost:3000/"],
  ]) {
    assert.equal((await callAuth(method, path)).status, 404, `${method} ${path}`)
  }
  assert.equal((await callAuth("GET", "/get-session")).status, 200)
  for (const path of ["/sign-in/email", "/sign-in/phone-number", "/sign-in/social", "/sign-out"]) {
    assert.notEqual((await callAuth("POST", path)).status, 404, path)
  }
})

// ── Uploads that no post used ────────────────────────────────────────────────

test("the cleaning removes the tagged uploads that no post uses and keeps the others", async () => {
  const config = { cloudName: "nube", apiKey: "123", apiSecret: "secreto" }
  const now = new Date("2026-12-12T09:00:00Z")
  const base = {
    authorName: "Ana", ascentDate: "2026-12-01", routeId: "R1", comment: "Hola", contactInfo: "a@a.co",
    rating: 5, status: "approved",
  }
  await db.delete(climbPost)
  await db.delete(campingPost)
  await db.delete(boulderPost)
  await db.insert(climbPost).values({
    ...base, id: "p1", mediaUrls: ["https://res.cloudinary.com/nube/image/upload/v1/usada.jpg"],
  })

  const listed: string[] = []
  const destroyed: string[] = []
  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    if (url.includes("/resources/")) {
      listed.push(url)
      assert.ok((init?.headers as Record<string, string>).authorization.startsWith("Basic "))
      const withFiles = url.includes("/image/tags/sin-publicar-2026-12-10")
      const resources = withFiles ? [{ public_id: "usada" }, { public_id: "huerfana" }] : []
      return new Response(JSON.stringify({ resources }), { status: 200 })
    }
    destroyed.push(String((init?.body as URLSearchParams).get("public_id")))
    return new Response(JSON.stringify({ result: "ok" }), { status: 200 })
  }) as typeof fetch

  const removed = await deleteOrphanMedia({ db }, { config, now, fetchImpl: fakeFetch })
  assert.equal(removed, 1)
  assert.deepEqual(destroyed, ["huerfana"])
  // 8 days × (images + videos); today and yesterday are not touched.
  assert.equal(listed.length, 16)
  assert.equal(orphanTagsToCheck(now).includes("sin-publicar-2026-12-11"), false)
  assert.equal(orphanTagsToCheck(now).includes("sin-publicar-2026-12-10"), true)

  // Without the Cloudinary key it does nothing, and it never deletes more than its limit.
  assert.equal(await deleteOrphanMedia({ db }, { config: null, now, fetchImpl: fakeFetch }), 0)
  destroyed.length = 0
  assert.equal(await deleteOrphanMedia({ db }, { config, now, fetchImpl: fakeFetch, limit: 0 }), 0)
  assert.equal(destroyed.length, 0)
})
