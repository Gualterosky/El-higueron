import assert from "node:assert/strict"
import test from "node:test"
import { compareItemCodes, computeComboAnalytics, durationDays, filterEquipmentRentals } from "./analytics"
import type { EquipmentItemRentalRow } from "./item-queries"

function rental(patch: Partial<EquipmentItemRentalRow>): EquipmentItemRentalRow {
  return {
    id: "r", itemId: "i", itemCode: "001", itemName: "Simond MT500", itemCategory: "carpa", itemTalla: null,
    itemPrice: 37000, itemImageUrl: null, rentedAt: "2026-12-01", returnedAt: null, createdAt: new Date(),
    comboRentalId: null, comboName: null, comboId: null, listPrice: null, ...patch,
  }
}

test("combo figures: each item counts its share, and the discount is against its own price", () => {
  const rentals = [
    rental({ id: "a", itemId: "t1", itemPrice: 37000, listPrice: 37000, comboRentalId: "c1", comboId: "k", comboName: "Descanso" }),
    rental({ id: "b", itemId: "m1", itemCategory: "otros", itemPrice: 12000, listPrice: 15000, comboRentalId: "c1", comboId: "k", comboName: "Descanso" }),
    rental({ id: "c", itemId: "t2" }),
  ]
  const combos = computeComboAnalytics(rentals)
  assert.equal(combos.comboRentals, 1)
  assert.equal(combos.itemRentals, 2)
  assert.equal(combos.revenue, 49000)
  assert.equal(combos.discount, 3000)
  assert.deepEqual(combos.byCombo, [{ key: "k", name: "Descanso", rentals: 1, revenue: 49000, discount: 3000 }])

  assert.deepEqual(filterEquipmentRentals(rentals, { kind: "single" }).map((r) => r.id), ["c"])
  assert.deepEqual(filterEquipmentRentals(rentals, { kind: "combo" }).map((r) => r.id), ["a", "b"])
})

test("a rental returned the same evening in Bogotá lasts one day, not two", () => {
  // 2026-12-02 at 8 p.m. in Bogotá is already 2026-12-03 in UTC.
  assert.equal(durationDays("2026-12-02", new Date("2026-12-03T01:00:00.000Z")), 1)
  assert.equal(durationDays("2026-12-02", new Date("2026-12-03T15:00:00.000Z")), 1)
  assert.equal(durationDays("2026-12-02", new Date("2026-12-04T15:00:00.000Z")), 2)
})

test("item codes sort by their number, not as text", () => {
  const codes = ["EQ-1000", "EQ-999", "EQ-2", "EQ-10"]
  assert.deepEqual([...codes].sort(compareItemCodes), ["EQ-2", "EQ-10", "EQ-999", "EQ-1000"])
})
