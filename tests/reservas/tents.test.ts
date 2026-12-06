import "../helpers/env"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, beforeEach, test } from "node:test"
import { eq, sql } from "drizzle-orm"
import {
  campingNightOccupancy, equipmentItem, reservation, reservationNotification,
  reservationStatusHistory, siteSettings,
} from "@/lib/db/schema"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Rental tents per night (migration 0038), with the real database functions. */

let db: TestDb
let close: () => Promise<void>

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

beforeEach(async () => {
  for (const table of [reservationNotification, reservationStatusHistory, reservation, campingNightOccupancy, equipmentItem, siteSettings]) {
    await db.delete(table)
  }
  await db.insert(siteSettings).values({ id: "default" })
  // Two usable tents and one in maintenance, which never counts.
  await db.insert(equipmentItem).values([
    { id: "t1", seq: 1, name: "Simond MT500", category: "carpa", price: 37000 },
    { id: "t2", seq: 2, name: "Simond MT500", category: "carpa", price: 37000, status: "rentado" },
    { id: "t3", seq: 3, name: "Simond MT500", category: "carpa", price: 37000, status: "mantenimiento" },
  ])
})

const day = (offset: number) => new Date(Date.now() - 5 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10)

/** Saves a booking and tries to hold its nights; returns the error text, or null when it fit. */
async function book(input: { tents: number; arrival: number; nights: number }) {
  const id = randomUUID()
  await db.insert(reservation).values({
    id, type: "camping", name: "Ana", contactInfo: "x", numberOfPeople: 2, tentCount: input.tents,
    arrivalDate: day(input.arrival), departureDate: day(input.arrival + input.nights), nights: input.nights,
  })
  try {
    await db.execute(sql`select claim_camping_nights(${id}, false)`)
    return { id, error: null }
  } catch (error) {
    await db.delete(reservation).where(eq(reservation.id, id))
    return { id, error: String((error as { cause?: unknown }).cause ?? error) }
  }
}
const tentsOn = async (offset: number) =>
  (await db.select().from(campingNightOccupancy).where(eq(campingNightOccupancy.date, day(offset))))[0]?.bookedTents ?? 0

test("two bookings on the same night cannot take more tents than there are", async () => {
  assert.equal((await book({ tents: 1, arrival: 5, nights: 2 })).error, null)
  assert.equal((await book({ tents: 1, arrival: 6, nights: 1 })).error, null)
  assert.equal(await tentsOn(6), 2)
  const third = await book({ tents: 1, arrival: 6, nights: 2 })
  assert.match(third.error ?? "", /camping_tents_exceeded/)
  // The failed booking left nothing behind.
  assert.equal(await tentsOn(6), 2)
  assert.equal(await tentsOn(7), 0)
})

test("other nights keep their tents, and bookings without tents are not limited", async () => {
  assert.equal((await book({ tents: 2, arrival: 5, nights: 1 })).error, null)
  assert.equal((await book({ tents: 2, arrival: 6, nights: 1 })).error, null)
  assert.equal((await book({ tents: 0, arrival: 5, nights: 1 })).error, null)
})

test("cancelling gives the tents back", async () => {
  const first = await book({ tents: 2, arrival: 5, nights: 2 })
  assert.equal(await tentsOn(5), 2)
  const { rows } = await db.execute(sql`select change_camping_reservation(${first.id}, 'cancelled', null, 'test', 'h1') as changed`)
  assert.deepEqual(rows, [{ changed: true }])
  assert.equal(await tentsOn(5), 0)
  assert.equal(await tentsOn(6), 0)
  assert.equal((await book({ tents: 2, arrival: 5, nights: 2 })).error, null)
})
