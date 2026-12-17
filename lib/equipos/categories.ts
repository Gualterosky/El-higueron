/**
 * Equipment categories (section 6.b.4 of system_architecture.md). Pure and client-safe.
 * The ones below live in the code, so the site works with an empty table; a row of
 * `equipment_category` with the same id changes its names, and the other rows are the
 * categories added from the panel. Items and combos store the id, never the name.
 */

export type EquipmentCategory = {
  id: string
  /** Spanish name, used in the panel and on the public pages. */
  name: string
  /** English name; "" = the Spanish one is shown. */
  nameEn: string
  /** Its items have a size ("talla"), like climbing shoes and boots. */
  hasSizes: boolean
}

/** Where unknown categories go. Never public, always the last one. */
export const OTHER_CATEGORY = "otros"

/** In the order they are shown. "carpa" also counts as a tent in the camping bookings. */
export const DEFAULT_EQUIPMENT_CATEGORIES: readonly EquipmentCategory[] = [
  { id: "casco", name: "Casco", nameEn: "Helmet", hasSizes: false },
  { id: "arnes", name: "Arnés", nameEn: "Harness", hasSizes: false },
  { id: "crashpad", name: "Crashpad", nameEn: "Crashpad", hasSizes: false },
  { id: "gatos", name: "Pies de gato", nameEn: "Climbing shoes", hasSizes: true },
  { id: "botas", name: "Botas", nameEn: "Boots", hasSizes: true },
  { id: "carpa", name: "Carpa de camping", nameEn: "Camping tent", hasSizes: false },
  { id: OTHER_CATEGORY, name: "Otros", nameEn: "Other", hasSizes: false },
]

export const CATEGORY_NAME_MAX_LENGTH = 40

/** Comes with the site: it can be renamed, not deleted. */
export function isDefaultCategory(id: string): boolean {
  return DEFAULT_EQUIPMENT_CATEGORIES.some((category) => category.id === id)
}

/** The default ones (with their saved names), then the added ones, and "otros" last. */
export function mergeCategories(saved: EquipmentCategory[]): EquipmentCategory[] {
  const byId = new Map(saved.map((category) => [category.id, category]))
  const defaults = DEFAULT_EQUIPMENT_CATEGORIES.map((category) => byId.get(category.id) ?? category)
  return [
    ...defaults.filter((category) => category.id !== OTHER_CATEGORY),
    ...saved.filter((category) => !isDefaultCategory(category.id)),
    ...defaults.filter((category) => category.id === OTHER_CATEGORY),
  ]
}

/** Name in the language of the page; an unknown category shows the name of "otros". */
export function categoryName(
  categories: readonly EquipmentCategory[],
  id: string,
  locale: string,
): string {
  const category =
    categories.find((entry) => entry.id === id) ??
    categories.find((entry) => entry.id === OTHER_CATEGORY)
  if (!category) return id
  return (locale === "en" && category.nameEn) || category.name
}

function normalizeName(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase()
}

/** "Combo" is taken too: the panel shows the combos as one more category. */
export function isCategoryNameTaken(
  categories: readonly EquipmentCategory[],
  name: string,
  exceptId?: string,
): boolean {
  const wanted = normalizeName(name)
  return (
    wanted === "combo" ||
    wanted === "combos" ||
    categories.some((category) => category.id !== exceptId && normalizeName(category.name) === wanted)
  )
}
