import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, test } from "node:test"
import type { db as appDb } from "@/lib/db"
import { boulderPost, campingPost, climbPost, contact, postReply, reservation, user } from "@/lib/db/schema"
import { countMyActivity, emptyListLinks } from "@/lib/cuenta/activity"
import { createTestDb, type TestDb } from "../helpers/test-db"

let db: TestDb
let close: () => Promise<void>
const asApp = () => db as unknown as typeof appDb

before(async () => {
  ;({ db, close } = await createTestDb())
  await db.insert(user).values([
    { id: "ana", name: "Ana", email: "ana@prueba.test" },
    { id: "beto", name: "Beto", email: "beto@prueba.test" },
  ])
  await db.insert(contact).values([
    { id: "verified", email: "ana@prueba.test", emailVerified: true, userId: "ana" },
    // Same person, but the email was never proved: it must not count.
    { id: "unverified", email: "ana@otro.test", emailVerified: false, userId: "ana" },
    { id: "phone", phone: "+573001112233", phoneVerified: true, userId: "ana" },
    // A phone typed but never proved by WhatsApp: it must not count either (section 35).
    { id: "phone-unproved", phone: "+573009998877", phoneVerified: false, userId: "ana" },
    { id: "other", email: "beto@prueba.test", emailVerified: true, userId: "beto" },
  ])
  const booking = { type: "camping", name: "X", contactInfo: "x", numberOfPeople: 2, arrivalDate: "2027-01-01" }
  await db.insert(reservation).values([
    { id: "r1", contactId: "verified", ...booking },
    { id: "r2", contactId: "phone", status: "cancelled", ...booking },
    { id: "r3", contactId: "unverified", ...booking },
    { id: "r4", contactId: "other", ...booking },
    { id: "r5", ...booking },
    { id: "r6", contactId: "phone-unproved", ...booking },
  ])
  const post = { authorName: "X", comment: "hola", contactInfo: "x", rating: 5 }
  await db.insert(climbPost).values([
    { id: "m1", ascentDate: "2026-12-01", routeId: "", contactId: "verified", ...post },
    { id: "m2", ascentDate: "2026-12-01", routeId: "", contactId: "unverified", ...post },
  ])
  await db.insert(campingPost).values({ id: "c1", visitDate: "2026-12-01", contactId: "phone", ...post })
  await db.insert(boulderPost).values({ id: "b1", visitDate: "2026-12-01", boulderName: "BLDR01", routeName: "PP01", contactId: "other", ...post })
  await db.insert(postReply).values({
    id: "p1", postType: "camping", postId: "c1", authorName: "X", comment: "hola", contactInfo: "x", contactId: "verified",
  })
})
after(() => close())

test("the counters of /cuenta use the same contacts as its lists", async () => {
  assert.deepEqual(await countMyActivity({ db: asApp() }, "ana"), { reservations: 2, publications: 3 })
  assert.deepEqual(await countMyActivity({ db: asApp() }, "beto"), { reservations: 1, publications: 1 })
})

test("a person without contacts counts zero", async () => {
  assert.deepEqual(await countMyActivity({ db: asApp() }, "nadie"), { reservations: 0, publications: 0 })
})

test("the empty-list buttons skip pages switched off in the panel", () => {
  const all = { muro: false, camping: false, boulder: false, reservas: false }
  assert.deepEqual(emptyListLinks(all), { book: "/reservas", publish: "/muro" })
  assert.deepEqual(emptyListLinks({ ...all, muro: true }), { book: "/reservas", publish: "/camping" })
  assert.deepEqual(emptyListLinks({ muro: true, camping: true, boulder: true, reservas: true }), {
    book: null,
    publish: null,
  })
})
