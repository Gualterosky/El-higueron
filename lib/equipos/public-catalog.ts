import { OTHER_CATEGORY, type EquipmentCategory } from "@/lib/equipos/categories"
import { EQUIPMENT_CATEGORY_IMAGES } from "@/lib/equipos/category-images"

/**
 * What the public /equipos page shows, built from the inventory of the panel
 * (section 6.b.2 of system_architecture.md). Pure: the query is in item-queries.ts.
 */

export type PublicEquipmentItem = {
  category: string
  name: string
  talla: string | null
  price: number | null
  imageUrl: string | null
  status: string
}

export type PublicCategory = {
  category: EquipmentCategory
  /** Items that can be rented right now (the rented ones are not listed). */
  available: PublicEquipmentItem[]
  imageUrl: string | null
  /** Null when no item of the category has a price. */
  price: { min: number; max: number } | null
}

/** Climbing shoes always show the group photo: one pair alone does not represent them. */
const FIXED_IMAGE_CATEGORIES: readonly string[] = ["gatos"]

function pickImage(
  category: string,
  available: PublicEquipmentItem[],
  items: PublicEquipmentItem[],
  random: () => number,
): string | null {
  const fixed = EQUIPMENT_CATEGORY_IMAGES[category] ?? null
  if (FIXED_IMAGE_CATEGORIES.includes(category)) return fixed
  const photos = (list: PublicEquipmentItem[]) =>
    list.flatMap((item) => (item.imageUrl ? [item.imageUrl] : []))
  const candidates = photos(available).length > 0 ? photos(available) : photos(items)
  return candidates[Math.floor(random() * candidates.length)] ?? fixed
}

/**
 * One entry per category that has at least one item out of maintenance, in the order of
 * `categories` ("otros" is not public). The photo is a random one of
 * its items, available ones first; the fixed photo is only used when none has a photo.
 */
export function buildPublicCatalog(
  inventory: PublicEquipmentItem[],
  categories: readonly EquipmentCategory[],
  random: () => number = Math.random,
): PublicCategory[] {
  return categories.flatMap((category) => {
    if (category.id === OTHER_CATEGORY) return []
    const items = inventory.filter(
      (item) => item.category === category.id && item.status !== "mantenimiento",
    )
    if (items.length === 0) return []
    const available = items.filter((item) => item.status === "disponible")
    const prices = items.flatMap((item) => (item.price != null ? [item.price] : []))
    return [{
      category,
      available,
      imageUrl: pickImage(category.id, available, items, random),
      price: prices.length > 0 ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
    }]
  })
}
