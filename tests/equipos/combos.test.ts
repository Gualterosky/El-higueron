import "../helpers/env"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, beforeEach, test } from "node:test"
import { eq, sql } from "drizzle-orm"
import {
  campingNightOccupancy, equipmentCombo, equipmentComboPart, equipmentComboRental, equipmentItem,
  equipmentItemRental, reservation, reservationNotification, reservationStatusHistory, siteSettings,
} from "@/lib/db/schema"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Combos (migration 0042) with the real database functions. */

let db: TestDb
let close: () => Promise<void>

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

beforeEach(async () => {
  for (const table of [
    equipmentItemRental, equipmentComboRental, equipmentComboPart, equipmentCombo,
    reservationNotification, reservationStatusHistory, reservation, campingNightOccupancy,
    equipmentItem, siteSettings,
  ]) {
    await db.delete(table)
  }
  await db.insert(siteSettings).values({ id: "default" })
  await db.insert(equipmentItem).values([
    { id: "t1", seq: 1, name: "Simond MT500", category: "carpa", price: 37000 },
    { id: "t2", seq: 2, name: "Simond MT500", category: "carpa", price: 37000 },
    { id: "m1", seq: 3, name: "Colchón inflable", category: "otros", price: 15000 },
    { id: "m2", seq: 4, name: "Colchón inflable", category: "otros", price: 15000 },
  ])
  await db.insert(equipmentCombo).values({ id: "c1", name: "Combo descanso", price: 49000 })
  await db.insert(equipmentComboPart).values([
    { id: "p1", comboId: "c1", position: 0, category: "carpa", modelName: "Simond MT500", quantity: 1, unitPrice: 37000 },
    { id: "p2", comboId: "c1", position: 1, category: "otros", modelName: "Colchón inflable", quantity: 1, unitPrice: 12000 },
  ])
})

const textArray = (values: string[]) => sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::text[]`
const intArray = (values: number[]) => sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::integer[]`

/** Same call as createComboRentalAction. Returns the error text, or null when it was saved. */
async function rentCombo(id: string, itemIds: string[], prices: number[], comboId = "c1") {
  try {
    await db.execute(sql`
      SELECT rent_equipment_combo(${id}, ${comboId}, '2026-12-01', NULL,
        ${textArray(itemIds)}, ${intArray(prices)}, ${textArray(itemIds.map(() => randomUUID()))})
    `)
    return null
  } catch (error) {
    return String((error as { cause?: unknown }).cause ?? error)
  }
}

const statusOf = async (id: string) =>
  (await db.select({ status: equipmentItem.status }).from(equipmentItem).where(eq(equipmentItem.id, id)))[0]?.status

test("renting a combo takes every item and saves each one's share of the price", async () => {
  assert.equal(await rentCombo("r1", ["t1", "m1"], [37000, 12000]), null)
  assert.equal(await statusOf("t1"), "rentado")
  assert.equal(await statusOf("m1"), "rentado")

  const [combo] = await db.select().from(equipmentComboRental)
  assert.equal(combo.comboName, "Combo descanso")
  assert.equal(combo.price, 49000)

  const rentals = await db.select().from(equipmentItemRental).orderBy(equipmentItemRental.itemId)
  assert.deepEqual(
    rentals.map((r) => [r.itemId, r.price, r.listPrice, r.comboRentalId]),
    [["m1", 12000, 15000, "r1"], ["t1", 37000, 37000, "r1"]],
  )
})

test("if one item is not available, none goes out", async () => {
  await db.update(equipmentItem).set({ status: "rentado" }).where(eq(equipmentItem.id, "m1"))
  assert.match((await rentCombo("r1", ["t1", "m1"], [37000, 12000])) ?? "", /equipment_not_available/)
  assert.equal(await statusOf("t1"), "disponible")
  assert.equal((await db.select().from(equipmentComboRental)).length, 0)
  assert.equal((await db.select().from(equipmentItemRental)).length, 0)
})

test("the same item twice, an inactive combo or a missing price are refused", async () => {
  assert.match((await rentCombo("r1", ["t1", "t1"], [37000, 12000])) ?? "", /equipment_not_available/)
  assert.equal(await statusOf("t1"), "disponible")
  await db.update(equipmentCombo).set({ active: false }).where(eq(equipmentCombo.id, "c1"))
  assert.match((await rentCombo("r2", ["t1", "m1"], [37000, 12000])) ?? "", /equipment_combo_unavailable/)
  await db.update(equipmentCombo).set({ active: true }).where(eq(equipmentCombo.id, "c1"))
  assert.match((await rentCombo("r3", ["t1", "m1"], [37000])) ?? "", /equipment_combo_invalid/)
})

test("cancelling the combo frees its items and erases its rentals", async () => {
  await rentCombo("r1", ["t1", "m1"], [37000, 12000])
  // The tent came back first; the mattress is still out.
  await db.update(equipmentItemRental).set({ returnedAt: new Date() }).where(eq(equipmentItemRental.itemId, "t1"))
  await db.update(equipmentItem).set({ status: "mantenimiento" }).where(eq(equipmentItem.id, "t1"))

  const { rows } = await db.execute(sql`
    WITH removed AS (
      DELETE FROM equipment_item_rental WHERE combo_rental_id = ${"r1"}
      RETURNING item_id, returned_at
    ), freed AS (
      UPDATE equipment_item SET status = 'disponible', updated_at = now()
      WHERE id IN (SELECT item_id FROM removed WHERE returned_at IS NULL)
    ), gone AS (
      DELETE FROM equipment_combo_rental WHERE id = ${"r1"} RETURNING id
    )
    SELECT id FROM gone
  `)
  assert.equal(rows.length, 1)
  assert.equal(await statusOf("m1"), "disponible")
  // An item that was already back is not touched (it may be in maintenance).
  assert.equal(await statusOf("t1"), "mantenimiento")
  assert.equal((await db.select().from(equipmentItemRental)).length, 0)
})

test("deleting a combo keeps the copy of its name in the rentals", async () => {
  await rentCombo("r1", ["t1", "m1"], [37000, 12000])
  await db.delete(equipmentCombo).where(eq(equipmentCombo.id, "c1"))
  const [combo] = await db.select().from(equipmentComboRental)
  assert.equal(combo.comboId, null)
  assert.equal(combo.comboName, "Combo descanso")
})

const day = (offset: number) => new Date(Date.now() - 5 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10)

async function book(input: { tents: number; comboTents: number; arrival: number; nights: number }) {
  const id = randomUUID()
  await db.insert(reservation).values({
    id, type: "camping", name: "Ana", contactInfo: "x", numberOfPeople: 2,
    tentCount: input.tents, comboTentCount: input.comboTents,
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

test("tents inside combos count against the tents of each night", async () => {
  // Two tents in the inventory: one alone and one in a combo fill the night.
  assert.equal((await book({ tents: 1, comboTents: 0, arrival: 5, nights: 1 })).error, null)
  const withCombo = await book({ tents: 0, comboTents: 1, arrival: 5, nights: 1 })
  assert.equal(withCombo.error, null)
  assert.match((await book({ tents: 0, comboTents: 1, arrival: 5, nights: 1 })).error ?? "", /camping_tents_exceeded/)

  // Cancelling gives the combo's tent back.
  await db.execute(sql`select change_camping_reservation(${withCombo.id}, 'cancelled', null, 'test', 'h1')`)
  const [night] = await db.select().from(campingNightOccupancy).where(eq(campingNightOccupancy.date, day(5)))
  assert.equal(night.bookedTents, 1)
  assert.equal((await book({ tents: 0, comboTents: 1, arrival: 5, nights: 1 })).error, null)
})
