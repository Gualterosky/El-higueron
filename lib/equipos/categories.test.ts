import assert from "node:assert/strict"
import { test } from "node:test"
import {
  DEFAULT_EQUIPMENT_CATEGORIES,
  categoryName,
  isCategoryNameTaken,
  mergeCategories,
  type EquipmentCategory,
} from "@/lib/equipos/categories"

const row = (patch: Partial<EquipmentCategory>): EquipmentCategory => ({
  id: "x", name: "Colchonetas", nameEn: "", hasSizes: false, ...patch,
})

test("without saved rows the default categories are used", () => {
  assert.deepEqual(mergeCategories([]), [...DEFAULT_EQUIPMENT_CATEGORIES])
})

test("a saved default category keeps its place, and the added ones go before otros", () => {
  const merged = mergeCategories([row({}), row({ id: "casco", name: "Cascos" })])
  assert.equal(merged.length, DEFAULT_EQUIPMENT_CATEGORIES.length + 1)
  assert.equal(merged[0].name, "Cascos")
  assert.deepEqual(merged.slice(-2).map(({ id }) => id), ["x", "otros"])
})

test("names: English when there is one, and otros for an unknown category", () => {
  const categories = mergeCategories([row({}), row({ id: "y", name: "Linternas", nameEn: "Headlamps" })])
  assert.equal(categoryName(categories, "y", "en"), "Headlamps")
  assert.equal(categoryName(categories, "y", "es"), "Linternas")
  assert.equal(categoryName(categories, "x", "en"), "Colchonetas")
  assert.equal(categoryName(categories, "deleted", "es"), "Otros")
})

test("a name cannot repeat, whatever its accents, capitals or spaces", () => {
  const categories = mergeCategories([])
  assert.equal(isCategoryNameTaken(categories, " ARNES "), true)
  assert.equal(isCategoryNameTaken(categories, "pies  de gato"), true)
  assert.equal(isCategoryNameTaken(categories, "Combo"), true)
  assert.equal(isCategoryNameTaken(categories, "Arnés", "arnes"), false)
  assert.equal(isCategoryNameTaken(categories, "Linternas"), false)
})
