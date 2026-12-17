import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, test } from "node:test"
import { and, eq } from "drizzle-orm"
import { equipmentCategory, equipmentCombo, equipmentComboPart, equipmentItem } from "@/lib/db/schema"
import { categoryName, mergeCategories } from "@/lib/equipos/categories"
import { categoryUnused } from "@/lib/equipos/category-queries"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Categories added from the panel (migration 0057), with the role of the site. */

let db: TestDb
let close: () => Promise<void>

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

/** Same DELETE as deleteEquipmentCategoryAction. */
const erase = async (id: string) =>
  (
    await db
      .delete(equipmentCategory)
      .where(and(eq(equipmentCategory.id, id), categoryUnused(id)))
      .returning({ id: equipmentCategory.id })
  ).length

test("a category is added and a default one is renamed twice without repeating its row", async () => {
  await db.insert(equipmentCategory).values({ id: "new", name: "Linternas", nameEn: "Headlamps", hasSizes: false })
  // Same statement as updateEquipmentCategoryAction for a category that comes with the site.
  for (const name of ["Cascos", "Cascos y gorras"]) {
    const data = { name, nameEn: "", hasSizes: false }
    await db
      .insert(equipmentCategory)
      .values({ id: "casco", ...data })
      .onConflictDoUpdate({ target: equipmentCategory.id, set: { ...data, updatedAt: new Date() } })
  }

  const rows = await db.select().from(equipmentCategory)
  assert.equal(rows.length, 2)
  const merged = mergeCategories(rows)
  assert.equal(categoryName(merged, "casco", "es"), "Cascos y gorras")
  assert.equal(categoryName(merged, "new", "en"), "Headlamps")
  await db.delete(equipmentCategory)
})

test("a category is only deleted when no item, deleted item or combo uses it", async () => {
  await db.insert(equipmentCategory).values([
    { id: "free", name: "Libre" },
    { id: "item", name: "Con objeto" },
    { id: "history", name: "Con historial" },
    { id: "combo", name: "En un combo" },
  ])
  await db.insert(equipmentItem).values([
    { id: "i1", seq: 1, name: "Uno", category: "item" },
    { id: "i2", seq: 2, name: "Dos", category: "history", deletedAt: new Date() },
  ])
  await db.insert(equipmentCombo).values({ id: "c1", name: "Combo", price: 1000 })
  await db.insert(equipmentComboPart).values({
    id: "p1", comboId: "c1", position: 0, category: "combo", modelName: "Tres", quantity: 1, unitPrice: 1000,
  })

  assert.equal(await erase("item"), 0)
  assert.equal(await erase("history"), 0)
  assert.equal(await erase("combo"), 0)
  assert.equal(await erase("free"), 1)
  assert.equal((await db.select().from(equipmentCategory)).length, 3)
})
