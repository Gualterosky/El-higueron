import "../helpers/env"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, beforeEach, test } from "node:test"
import { eq, sql } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import {
  campingNightOccupancy, contact, reservation, reservationNotification,
  reservationStatusHistory, siteSettings, user,
} from "@/lib/db/schema"
import { cancelOwnReservation, releaseOldPendingReservations } from "@/lib/reservas/release"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Cancelling one's own booking and releasing old requests, with the real functions. */

let db: TestDb
let close: () => Promise<void>
const deps = () => ({ db: db as unknown as typeof appDb })

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

beforeEach(async () => {
  for (const table of [reservationNotification, reservationStatusHistory, reservation, campingNightOccupancy, contact, user, siteSettings]) {
    await db.delete(table)
  }
  await db.insert(siteSettings).values({ id: "default", campingCapacityPerNight: 30 })
  await db.insert(user).values([
    { id: "ana", name: "Ana", email: "ana@prueba.test", emailVerified: true },
    { id: "otra", name: "Otra", email: "otra@prueba.test", emailVerified: true },
  ])
  await db.insert(contact).values([
    { id: "correo", email: "ana@prueba.test", userId: "ana", emailVerified: true },
    { id: "telefono", phone: "+573001112233", userId: "ana" },
  ])
})

const day = (offset: number) => new Date(Date.now() - 5 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10)

/** A booking of 3 people and 2 nights that already holds its places. */
async function book(input: { contactId?: string; arrival?: number; hoursAgo?: number; email?: string | null; people?: number } = {}) {
  const { contactId = "correo", arrival = 5, hoursAgo = 0, email = "ana@prueba.test", people = 3 } = input
  const id = randomUUID()
  await db.insert(reservation).values({
    id, type: "camping", name: "Ana", contactInfo: "x", contactId, contactEmail: email, numberOfPeople: people,
    arrivalDate: day(arrival), departureDate: day(arrival + 2), nights: 2,
  })
  await db.execute(sql`select claim_camping_nights(${id}, false)`)
  await db.update(reservation)
    .set({ createdAt: sql`now() - make_interval(hours => ${hoursAgo}::int)` })
    .where(eq(reservation.id, id))
  return id
}
const status = async (id: string) => (await db.select().from(reservation).where(eq(reservation.id, id)))[0].status
const held = async () => (await db.select().from(campingNightOccupancy)).reduce((sum, row) => sum + row.bookedPeople, 0)
const kinds = async () => (await db.select().from(reservationNotification)).map((row) => row.kind).sort()
const cancel = (reservationId: string, userId = "ana") => cancelOwnReservation(deps(), { reservationId, userId })
const setHours = (hours: number | null) => db.update(siteSettings).set({ pendingReservationHours: hours })

// ── Cancelling ───────────────────────────────────────────────────────────────

test("cancels, frees the places, leaves a record and tells both sides", async () => {
  const id = await book()
  assert.equal(await held(), 6)
  assert.equal(await cancel(id), true)
  assert.equal(await status(id), "cancelled")
  assert.equal(await held(), 0)
  assert.deepEqual(await kinds(), ["cancelled", "cancelled_admin"])
  const [change] = await db.select().from(reservationStatusHistory)
  assert.equal(change.actorUserId, "ana")
  assert.equal(change.reason, "cancelled_by_visitor")
})

test("a confirmed booking can be cancelled, and only once", async () => {
  const id = await book()
  await db.update(reservation).set({ status: "confirmed" })
  assert.deepEqual((await Promise.all([cancel(id), cancel(id)])).sort(), [false, true])
  assert.equal(await held(), 0)
})

test("nobody cancels the booking of another person", async () => {
  const id = await book()
  assert.equal(await cancel(id, "otra"), false)
  assert.equal(await cancel(randomUUID()), false)
  assert.equal(await status(id), "pending")
  assert.equal(await held(), 6)
})

test("a phone, or an email without proof, is not enough", async () => {
  const byPhone = await book({ contactId: "telefono", email: null })
  assert.equal(await cancel(byPhone), false)
  const byEmail = await book()
  await db.update(contact).set({ emailVerified: false })
  assert.equal(await cancel(byEmail), false)
})

test("it is too late on the arrival day", async () => {
  assert.equal(await cancel(await book({ arrival: 0 })), false)
  assert.equal(await cancel(await book({ arrival: -1 })), false)
  assert.equal(await cancel(await book({ arrival: 1 })), true)
})

// ── Releasing ────────────────────────────────────────────────────────────────

test("nothing is released while it is off", async () => {
  await book({ hoursAgo: 900 })
  assert.deepEqual(await releaseOldPendingReservations(deps()), [])
  assert.equal(await held(), 6)
})

test("releases only what waited too long", async () => {
  await setHours(48)
  const old = await book({ hoursAgo: 49 })
  const recent = await book({ hoursAgo: 47 })
  assert.deepEqual(await releaseOldPendingReservations(deps()), [old])
  assert.equal(await status(old), "cancelled")
  assert.equal(await status(recent), "pending")
  assert.equal(await held(), 6)
  assert.deepEqual(await kinds(), ["expired", "expired_admin"])
  assert.deepEqual(await releaseOldPendingReservations(deps()), [])
})

test("confirmed bookings and past dates are never released", async () => {
  await setHours(24)
  const confirmed = await book({ hoursAgo: 100 })
  await db.update(reservation).set({ status: "confirmed" })
  const past = await book({ hoursAgo: 100, arrival: -10 })
  assert.deepEqual(await releaseOldPendingReservations(deps()), [])
  assert.equal(await status(confirmed), "confirmed")
  assert.equal(await status(past), "pending")
})

test("a request confirmed just before being released stays confirmed", async () => {
  await setHours(24)
  const id = await book({ hoursAgo: 100 })
  await db.update(reservation).set({ status: "confirmed" })
  const { rows } = await db.execute(sql`select expire_camping_reservation(${id}, 'h') as changed`)
  assert.deepEqual(rows, [{ changed: false }])
  assert.equal(await status(id), "confirmed")
})

test("a customer without email is released and only the team is told", async () => {
  await setHours(24)
  await book({ hoursAgo: 25, contactId: "telefono", email: null })
  assert.equal((await releaseOldPendingReservations(deps())).length, 1)
  assert.deepEqual(await kinds(), ["expired_admin"])
})

// ── Groups (migration 0041: 15 people or more wait 24 hours by default) ─────────

test("a group is released after its own hours, even with the general release off", async () => {
  const late = await book({ people: 20, hoursAgo: 25 })
  const early = await book({ people: 20, hoursAgo: 23, arrival: 10 })
  const small = await book({ people: 14, hoursAgo: 100, arrival: 15 })
  assert.deepEqual(await releaseOldPendingReservations(deps()), [late])
  assert.equal(await status(early), "pending")
  assert.equal(await status(small), "pending")
})

test("small requests keep the general hours and groups keep theirs", async () => {
  await setHours(72)
  const small = await book({ people: 4, hoursAgo: 50 })
  const group = await book({ people: 15, hoursAgo: 50, arrival: 10 })
  assert.deepEqual(await releaseOldPendingReservations(deps()), [group])
  assert.equal(await status(small), "pending")
})

test("without group hours a group waits like any other request", async () => {
  await db.update(siteSettings).set({ groupPendingHours: null })
  await book({ people: 25, hoursAgo: 30 })
  assert.deepEqual(await releaseOldPendingReservations(deps()), [])
  await setHours(24)
  assert.equal((await releaseOldPendingReservations(deps())).length, 1)
})

test("a confirmed group is never released", async () => {
  const id = await book({ people: 20, hoursAgo: 40 })
  await db.update(reservation).set({ status: "confirmed" })
  assert.deepEqual(await releaseOldPendingReservations(deps()), [])
  assert.equal(await status(id), "confirmed")
})

test("one broken booking does not stop the others", async () => {
  await setHours(24)
  const broken = await book({ hoursAgo: 60 })
  await db.delete(campingNightOccupancy)
  const good = await book({ hoursAgo: 50, arrival: 15 })
  assert.deepEqual(await releaseOldPendingReservations(deps()), [good])
  assert.equal(await status(broken), "pending")
})
