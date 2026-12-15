import "../helpers/env"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, beforeEach, test } from "node:test"
import { eq, sql } from "drizzle-orm"
import {
  campingNightEquipment, campingNightOccupancy, equipmentItem, reservation, reservationNotification,
  reservationStatusHistory, siteSettings,
} from "@/lib/db/schema"
import { findEquipmentFullNights } from "@/lib/reservas/equipment-nights"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Equipment of the combos, per night and model (migration 0055), with the real functions. */

let db: TestDb
let close: () => Promise<void>

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

beforeEach(async () => {
  for (const table of [
    reservationNotification, reservationStatusHistory, reservation, campingNightEquipment,
    campingNightOccupancy, equipmentItem, siteSettings,
  ]) {
    await db.delete(table)
  }
  await db.insert(siteSettings).values({ id: "default" })
  // Plenty of tents, so only the mattresses limit. Two mattresses, plus one in maintenance
  // that never counts.
  await db.insert(equipmentItem).values([
    ...[1, 2, 3, 4].map((n) => ({ id: `t${n}`, seq: n, name: "Simond MT500", category: "carpa", price: 37000 })),
    { id: "m1", seq: 10, name: "Colchóneta  inflable", category: "otros", price: 5000 },
    { id: "m2", seq: 11, name: "Colchóneta inflable", category: "otros", price: 5000, status: "rentado" },
    { id: "m3", seq: 12, name: "Colchóneta inflable", category: "otros", price: 5000, status: "mantenimiento" },
  ])
})

const day = (offset: number) => new Date(Date.now() - 5 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10)

const line = (quantity: number, mattress = "colchóneta inflable") => ({
  comboId: "c1", name: "Camping", quantity, pricePerNight: 49000, listPricePerNight: 50000, tentsPerUnit: 1,
  parts: [
    { category: "carpa", name: "Simond MT500", quantity: 1 },
    { category: "otros", name: mattress, quantity: 1 },
  ],
})

/** Saves a booking with these combo lines and tries to hold its nights. */
async function book(lines: ReturnType<typeof line>[], arrival: number, nights: number) {
  const id = randomUUID()
  const units = lines.reduce((sum, entry) => sum + entry.quantity, 0)
  await db.insert(reservation).values({
    id, type: "camping", name: "Ana", contactInfo: "x", numberOfPeople: 2, comboTentCount: units,
    combos: lines, arrivalDate: day(arrival), departureDate: day(arrival + nights), nights,
  })
  try {
    await db.execute(sql`select claim_camping_nights(${id}, false)`)
    return { id, error: null }
  } catch (error) {
    await db.delete(reservation).where(eq(reservation.id, id))
    return { id, error: String((error as { cause?: unknown }).cause ?? error) }
  }
}
const held = async (offset: number) =>
  (await db.select().from(campingNightEquipment).where(eq(campingNightEquipment.date, day(offset))))[0]?.bookedUnits ?? 0

test("two bookings on the same night cannot take more mattresses than the inventory has", async () => {
  assert.equal((await book([line(1)], 5, 2)).error, null)
  assert.equal((await book([line(1)], 6, 1)).error, null)
  assert.equal(await held(6), 2)
  const third = await book([line(1)], 6, 2)
  assert.match(third.error ?? "", /camping_equipment_exceeded/)
  // The refused booking left nothing behind, not even on the night that did fit.
  assert.equal(await held(6), 2)
  assert.equal(await held(7), 0)
  // Another night is untouched.
  assert.equal((await book([line(2)], 20, 1)).error, null)
})

test("adding an item to the inventory raises the limit by itself", async () => {
  assert.equal((await book([line(2)], 5, 1)).error, null)
  assert.match((await book([line(1)], 5, 1)).error ?? "", /camping_equipment_exceeded/)
  await db.insert(equipmentItem).values({ id: "m4", seq: 13, name: "Colchóneta inflable", category: "otros", price: 5000 })
  assert.equal((await book([line(1)], 5, 1)).error, null)
  assert.equal(await held(5), 3)
})

test("two lines of the same booking that share a model are added together", async () => {
  const error = (await book([line(1), line(2)], 5, 1)).error
  assert.match(error ?? "", /camping_equipment_exceeded/)
})

test("cancelling gives the equipment back", async () => {
  const first = await book([line(2)], 5, 2)
  assert.equal(await held(5), 2)
  const { rows } = await db.execute(sql`select change_camping_reservation(${first.id}, 'cancelled', null, 'test', 'h1') as changed`)
  assert.deepEqual(rows, [{ changed: true }])
  assert.equal(await held(5), 0)
  assert.equal(await held(6), 0)
  assert.equal((await book([line(2)], 5, 2)).error, null)
})

test("a booking with no combos, or with only tents, is never limited", async () => {
  assert.equal((await book([], 5, 1)).error, null)
  const tentsOnly = { ...line(2), parts: [{ category: "carpa", name: "Simond MT500", quantity: 1 }] }
  assert.equal((await book([tentsOnly], 5, 1)).error, null)
  assert.equal(await held(5), 0)
})

test("it says which nights are full", async () => {
  assert.equal((await book([line(2)], 6, 1)).error, null)
  const full = await findEquipmentFullNights(db as never, [line(1)], [day(5), day(6), day(7)])
  assert.deepEqual(full, [day(6)])
})
