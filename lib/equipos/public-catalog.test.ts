import assert from "node:assert/strict"
import { test } from "node:test"
import { DEFAULT_EQUIPMENT_CATEGORIES, mergeCategories } from "@/lib/equipos/categories"
import { EQUIPMENT_CATEGORY_IMAGES } from "@/lib/equipos/category-images"
import { buildPublicCatalog as build, type PublicEquipmentItem } from "@/lib/equipos/public-catalog"

const buildPublicCatalog = (items: PublicEquipmentItem[], random?: () => number) =>
  build(items, DEFAULT_EQUIPMENT_CATEGORIES, random)

const item = (patch: Partial<PublicEquipmentItem>): PublicEquipmentItem => ({
  category: "casco", name: "Petzl", talla: null, price: 5000, imageUrl: null, status: "disponible", ...patch,
})

test("a category added from the panel shows by itself, without a fixed photo", () => {
  const categories = mergeCategories([{ id: "new", name: "Colchonetas", nameEn: "", hasSizes: false }])
  const [entry] = build([item({ category: "new" })], categories)
  assert.equal(entry.category.name, "Colchonetas")
  assert.equal(entry.imageUrl, null)
  assert.equal(build([item({ category: "new", imageUrl: "a" })], categories)[0].imageUrl, "a")
})

test("only categories with items out of maintenance are shown, and never otros", () => {
  const catalog = buildPublicCatalog([
    item({ category: "carpa" }),
    item({ category: "casco", status: "rentado" }),
    item({ category: "arnes", status: "mantenimiento" }),
    item({ category: "otros" }),
  ])
  assert.deepEqual(catalog.map((entry) => entry.category.id), ["casco", "carpa"])
  // Everything rented: the category stays, with nothing available.
  assert.equal(catalog[0].available.length, 0)
})

test("the photo is a random one of the available items", () => {
  const items = [
    item({ imageUrl: "a" }),
    item({ imageUrl: "b" }),
    item({ imageUrl: null }),
    item({ imageUrl: "rented", status: "rentado" }),
    item({ imageUrl: "broken", status: "mantenimiento" }),
  ]
  assert.equal(buildPublicCatalog(items, () => 0)[0].imageUrl, "a")
  assert.equal(buildPublicCatalog(items, () => 0.999)[0].imageUrl, "b")
})

test("without photos of available items it uses a rented one, and then the fixed photo", () => {
  const rented = item({ imageUrl: "rented", status: "rentado" })
  const broken = item({ imageUrl: "broken", status: "mantenimiento" })
  assert.equal(buildPublicCatalog([item({}), rented, broken])[0].imageUrl, "rented")
  assert.equal(buildPublicCatalog([item({}), broken])[0].imageUrl, EQUIPMENT_CATEGORY_IMAGES.casco)
})

test("climbing shoes keep their fixed photo", () => {
  const [gatos] = buildPublicCatalog([item({ category: "gatos", imageUrl: "a" })])
  assert.equal(gatos.imageUrl, EQUIPMENT_CATEGORY_IMAGES.gatos)
})

test("the price range leaves out items in maintenance and items without price", () => {
  const [casco] = buildPublicCatalog([
    item({ price: 5000 }),
    item({ price: 8000, status: "rentado" }),
    item({ price: 1000, status: "mantenimiento" }),
    item({ price: null }),
  ])
  assert.deepEqual(casco.price, { min: 5000, max: 8000 })
  assert.equal(buildPublicCatalog([item({ price: null })])[0].price, null)
})
