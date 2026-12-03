import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import { eq } from "drizzle-orm"
import { createAuth, type Auth } from "@/lib/auth/create-auth"
import { parseProfile, updateProfile, type ProfileValues } from "@/lib/auth/profile"
import { contact, user } from "@/lib/db/schema"
import type { db as appDb } from "@/lib/db"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** "My profile", against a Postgres in memory. */

const BASE = "http://localhost:3000"
const PASSWORD = "Clave-inicial-1"

let db: TestDb
let close: () => Promise<void>
let auth: Auth
let userId: string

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

async function createUser(email: string, phoneNumber: string | null = null) {
  const created = await auth.api.createUser({
    body: { name: "Persona", email, password: PASSWORD, role: "visitante" as "user" },
  })
  await db
    .update(user)
    .set({ phoneNumber, emailVerified: true, phoneNumberVerified: phoneNumber !== null })
    .where(eq(user.id, created.user.id))
  return created.user.id
}

beforeEach(async () => {
  await db.delete(contact)
  await db.delete(user)
  userId = await createUser("ana@prueba.test", "+573001112233")
})

const save = (values: ProfileValues, verifiedEmail?: string) =>
  updateProfile({ db: db as unknown as typeof appDb }, userId, values, verifiedEmail)

const row = async (id = userId) => (await db.select().from(user).where(eq(user.id, id)))[0]

async function signIn(path: string, body: unknown) {
  const response = await auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify(body),
    }),
  )
  return response.status
}

test("what the person types is cleaned", () => {
  assert.deepEqual(
    parseProfile({ name: "  Ana Paz ", email: " ANA@Correo.CO ", phone: "300 111 22 33" }),
    { ok: true, values: { name: "Ana Paz", email: "ana@correo.co", phone: "+573001112233" } },
  )
})

test("wrong data is rejected with a reason", () => {
  const error = (input: unknown) => {
    const result = parseProfile(input)
    return result.ok ? null : result.error
  }
  const good = { name: "Ana", email: "ana@correo.co", phone: "" }
  assert.equal(error(good), null)
  assert.equal(error({ ...good, name: "   " }), "invalid_name")
  assert.equal(error({ ...good, email: "no-es-correo" }), "invalid_email")
  assert.equal(error({ ...good, email: "phone-573001112233@phone.elhigueron.xyz" }), "invalid_email")
  assert.equal(error({ ...good, phone: "123" }), "invalid_phone")
  assert.equal(error({ ...good, email: "", phone: "" }), "contact_required")
  assert.equal(error(null), "invalid_name")
  assert.equal(error({ ...good, email: { $ne: "" } }), "invalid_email")
})

test("after the change, the new email and phone sign in and the old ones do not", async () => {
  assert.equal(
    await save(
      { name: "Ana Paz", email: "nueva@prueba.test", phone: "+573009998877" },
      "nueva@prueba.test",
    ),
    null,
  )
  assert.equal((await row()).emailVerified, true)
  assert.equal((await row()).name, "Ana Paz")
  const byEmail = (email: string) => signIn("/sign-in/email", { email, password: PASSWORD })
  const byPhone = (phoneNumber: string) =>
    signIn("/sign-in/phone-number", { phoneNumber, password: PASSWORD })
  assert.equal(await byEmail("nueva@prueba.test"), 200)
  assert.equal(await byEmail("ana@prueba.test"), 401)
  assert.equal(await byPhone("+573009998877"), 200)
  assert.equal(await byPhone("+573001112233"), 401)
})

test("a new email is not saved without its code", async () => {
  const before = await row()
  const values = { name: "Otra", email: "nueva@prueba.test", phone: "+573009998877" }
  assert.equal(await save(values), "code_required")
  assert.equal(await save(values, "otra@prueba.test"), "code_required")
  assert.deepEqual(await row(), before)
})

test("a new phone is not verified; an unchanged email keeps its mark", async () => {
  await save({ name: "Otra", email: "ana@prueba.test", phone: "+573009998877" })
  const saved = await row()
  assert.equal(saved.emailVerified, true)
  assert.equal(saved.phoneNumberVerified, false)
})

test("the email or phone of another account cannot be taken", async () => {
  const other = await createUser("luis@prueba.test", "+573005554433")
  assert.equal(await save({ name: "Ana", email: "luis@prueba.test", phone: null }), "email_taken")
  assert.equal(
    await save({ name: "Ana", email: "ana@prueba.test", phone: "+573005554433" }),
    "phone_taken",
  )
  assert.equal((await row()).email, "ana@prueba.test")
  assert.equal((await row(other)).email, "luis@prueba.test")
})

test("without email, the technical one follows the phone", async () => {
  assert.equal(await save({ name: "Ana", email: null, phone: "+573009998877" }), null)
  assert.equal((await row()).email, "phone-573009998877@phone.elhigueron.xyz")
  assert.equal(await save({ name: "Ana", email: null, phone: "+573007776655" }), null)
  assert.equal((await row()).email, "phone-573007776655@phone.elhigueron.xyz")
})

test("the role and other accounts do not change", async () => {
  const other = await createUser("luis@prueba.test")
  const before = await row(other)
  await save({ name: "Ana", email: "nueva@prueba.test", phone: null }, "nueva@prueba.test")
  assert.deepEqual(await row(other), before)
  assert.equal((await row()).role, "visitante")
})

test("typing another person's email does not show their bookings", async () => {
  await db.insert(contact).values({ id: "c1", email: "victima@prueba.test" })
  assert.equal(
    await save({ name: "Ana", email: "victima@prueba.test", phone: null }),
    "code_required",
  )
  const [untouched] = await db.select().from(contact).where(eq(contact.id, "c1"))
  assert.equal(untouched.userId, null)
})
