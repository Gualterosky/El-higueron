import assert from "node:assert/strict"
import { test } from "node:test"
import {
  comboAssignedTotal,
  comboAvailableUnits,
  comboListPrice,
  comboPartImages,
  comboPartLabel,
  comboPartPrices,
  comboTentsPerUnit,
  itemMatchesPart,
  partListPrice,
  splitComboPrice,
  validateComboDefinition,
} from "./combos"

const tent = { category: "carpa", modelName: "Simond MT500", quantity: 1, unitPrice: 37000 }
const mattress = { category: "otros", modelName: "Colchón inflable", quantity: 1, unitPrice: 12000 }

test("the parts must add up to the combo price", () => {
  assert.equal(validateComboDefinition({ price: 49000, parts: [tent, mattress] }), null)
  assert.equal(validateComboDefinition({ price: 50000, parts: [tent, mattress] }), "combo_price_mismatch")
  assert.equal(comboAssignedTotal([{ quantity: 2, unitPrice: 37000 }, { quantity: 2, unitPrice: 12000 }]), 98000)
})

test("the combo mosaic takes one picture per part, from items of that model", () => {
  const items = [
    { category: "carpa", name: "Simond MT500", imageUrl: null },
    { category: "carpa", name: "simond  mt500 ", imageUrl: "/tent.jpg" },
    { category: "otros", name: "Colchón inflable", imageUrl: "/mat.jpg" },
    { category: "otros", name: "Linterna", imageUrl: "/light.jpg" },
  ]
  assert.deepEqual(comboPartImages([tent, mattress], items), ["/tent.jpg", "/mat.jpg"])
  // A model without pictures is skipped; the same picture counts once.
  assert.deepEqual(
    comboPartImages([{ category: "otros", modelName: "Saco" }, mattress, { ...mattress, category: "otros" }], items),
    ["/mat.jpg"],
  )
  assert.deepEqual(comboPartImages([], items), [])
})

test("a combo has two or more objects and no repeated model", () => {
  assert.equal(validateComboDefinition({ price: 0, parts: [] }), "combo_no_parts")
  assert.equal(validateComboDefinition({ price: 37000, parts: [tent] }), "combo_too_few_units")
  assert.equal(validateComboDefinition({ price: 74000, parts: [{ ...tent, quantity: 2 }] }), null)
  assert.equal(
    validateComboDefinition({ price: 74000, parts: [tent, { ...tent, modelName: " simond  mt500 " }] }),
    "combo_duplicate_part",
  )
})

test("a model is the category plus the name, ignoring case and spaces", () => {
  assert.equal(itemMatchesPart({ category: "carpa", name: "simond mt500 " }, tent), true)
  assert.equal(itemMatchesPart({ category: "otros", name: "Simond MT500" }, tent), false)
})

test("the proportional split is exact in whole pesos", () => {
  const prices = splitComboPrice(49000, [
    { quantity: 1, referencePrice: 37000 },
    { quantity: 1, referencePrice: 15000 },
  ])
  assert.equal(prices[0] + prices[1], 49000)
  assert.ok(prices[0] > prices[1])
  // Without normal prices, it splits equally; the odd peso goes somewhere.
  const even = splitComboPrice(10001, [
    { quantity: 1, referencePrice: null },
    { quantity: 1, referencePrice: null },
  ])
  assert.equal(even[0] + even[1], 10001)
})

test("units, tents and normal price of a combo", () => {
  const items = [
    { category: "carpa", name: "Simond MT500", price: 37000 },
    { category: "carpa", name: "Simond MT500", price: 40000 },
    { category: "otros", name: "Colchón inflable", price: 15000 },
  ]
  assert.equal(comboAvailableUnits([tent, mattress], items), 1)
  assert.equal(comboAvailableUnits([{ ...tent, quantity: 2 }], items), 1)
  assert.equal(comboAvailableUnits([{ ...tent, quantity: 3 }], items), 0)
  assert.equal(comboTentsPerUnit([{ ...tent, quantity: 2 }, mattress]), 2)
  assert.equal(comboListPrice([tent, mattress], items), 52000)
  assert.equal(comboListPrice([tent, { ...mattress, modelName: "Otro" }], items), null)
})

test("the normal price of a part is the lowest one of its model", () => {
  const items = [
    { category: "carpa", name: "Simond MT500", price: 40000 },
    { category: "carpa", name: "simond mt500", price: 37000 },
    { category: "otros", name: "Colchón inflable", price: null },
  ]
  assert.equal(partListPrice(tent, items), 37000)
  assert.equal(partListPrice(mattress, items), null)
})

test("the saving of the combo is spread over every part and adds up to its price", () => {
  const parts = [
    { quantity: 1, listPrice: 37000 },
    { quantity: 1, listPrice: 15000 },
    { quantity: 1, listPrice: 5000 },
  ]
  assert.deepEqual(comboPartPrices(52000, parts), [
    { normal: 37000, inCombo: 34000 },
    { normal: 15000, inCombo: 13500 },
    { normal: 5000, inCombo: 4500 },
  ])
  // Any price: the total is exact and no part is dearer than alone or below zero.
  for (const price of [0, 1, 333, 20001, 49999, 56501, 56999]) {
    const shown = comboPartPrices(price, [...parts, { quantity: 3, listPrice: 1100 }])
    assert.equal(shown.reduce((sum, part) => sum + (part.inCombo ?? part.normal ?? 0), 0), price)
    assert.ok(shown.every((part) => part.inCombo == null || (part.inCombo >= 0 && part.inCombo < part.normal!)))
  }
})

test("without a real saving, or without every price, no discount is shown", () => {
  const parts = [{ quantity: 2, listPrice: 10000 }, { quantity: 1, listPrice: 5000 }]
  assert.deepEqual(comboPartPrices(25000, parts), [{ normal: 20000, inCombo: null }, { normal: 5000, inCombo: null }])
  assert.deepEqual(comboPartPrices(30000, parts)[0], { normal: 20000, inCombo: null })
  assert.deepEqual(comboPartPrices(1000, [{ quantity: 1, listPrice: 5000 }, { quantity: 1, listPrice: null }]), [
    { normal: 5000, inCombo: null },
    { normal: null, inCombo: null },
  ])
})

test("part labels skip the word 'Otros'", () => {
  assert.equal(comboPartLabel("Carpa", "carpa", "Simond MT500"), "Carpa Simond MT500")
  assert.equal(comboPartLabel("Otros", "otros", "Colchón inflable"), "Colchón inflable")
})
