import { isEquipmentItemCategory } from "@/lib/equipos/types"

/** Search and filters of the equipment lists in the panel (pure, client-safe). */

export type EquipmentItemFilters = {
  /** Free text: name, code, category or size. */
  query: string
  /** "all" or a category. */
  category: string
  /** "all" or a size. */
  talla: string
  /** "all" or a status. */
  status: string
}

export const EMPTY_ITEM_FILTERS: EquipmentItemFilters = {
  query: "",
  category: "all",
  talla: "all",
  status: "all",
}

type FilterableItem = {
  code: string
  name: string
  category: string
  talla: string | null
  status: string
}

/** Lowercase without accents: "Arnés" and "arnes" are the same search. */
function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
}

function categoryOf(item: FilterableItem): string {
  return isEquipmentItemCategory(item.category) ? item.category : "otros"
}

/** Sizes of the items in `category` ("all" = every item), in natural order (9, 10, 40.5). */
export function tallaOptions(items: FilterableItem[], category: string): string[] {
  const sizes = new Set<string>()
  for (const item of items) {
    if (category !== "all" && categoryOf(item) !== category) continue
    if (item.talla) sizes.add(item.talla)
  }
  return [...sizes].sort((a, b) => a.localeCompare(b, "es", { numeric: true }))
}

/** Every word of the query must match. "#012" looks only at the code. */
export function filterEquipmentItems<T extends FilterableItem>(
  items: T[],
  filters: EquipmentItemFilters,
  categoryLabel: (category: string) => string,
): T[] {
  const words = normalize(filters.query).split(/\s+/).filter(Boolean)

  return items.filter((item) => {
    const category = categoryOf(item)
    if (filters.category !== "all" && category !== filters.category) return false
    if (filters.talla !== "all" && item.talla !== filters.talla) return false
    if (filters.status !== "all" && item.status !== filters.status) return false

    const text = normalize([categoryLabel(category), item.name, item.talla ?? ""].join(" "))
    return words.every((word) =>
      word.startsWith("#")
        ? item.code.includes(word.slice(1))
        : text.includes(word) || item.code.includes(word),
    )
  })
}
