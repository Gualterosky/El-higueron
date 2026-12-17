import { asc, sql } from "drizzle-orm"
import { unstable_cache } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import { db } from "@/lib/db"
import { equipmentCategory } from "@/lib/db/schema"
import {
  DEFAULT_EQUIPMENT_CATEGORIES,
  mergeCategories,
  type EquipmentCategory,
} from "@/lib/equipos/categories"

export const EQUIPMENT_CATEGORIES_TAG = "equipment-categories"

/** Straight from the database, for the actions that check names. Throws if it fails. */
export async function readEquipmentCategories(): Promise<EquipmentCategory[]> {
  const rows = await db
    .select({
      id: equipmentCategory.id,
      name: equipmentCategory.name,
      nameEn: equipmentCategory.nameEn,
      hasSizes: equipmentCategory.hasSizes,
    })
    .from(equipmentCategory)
    .orderBy(asc(equipmentCategory.createdAt), asc(equipmentCategory.id))
  return mergeCategories(rows)
}

/** The tag also expires the prerendered home page, which shows some names. */
const cachedCategories = unstable_cache(readEquipmentCategories, ["equipment-categories"], {
  tags: [EQUIPMENT_CATEGORIES_TAG],
})

/** Postgres code 42P01: the table does not exist, so migration 0057 is still pending. */
function isTableMissing(error: unknown): boolean {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause
  return cause?.code === "42P01"
}

/**
 * Every category, in the order it is shown. If the table cannot be read (for example,
 * migration 0057 is not applied yet) the site keeps working with the default ones, which
 * are never cached.
 */
export async function getEquipmentCategories(): Promise<EquipmentCategory[]> {
  try {
    return await cachedCategories()
  } catch (error) {
    unstable_rethrow(error)
    if (isTableMissing(error)) {
      console.warn("[equipos] equipment_category does not exist yet: run pnpm db:migrate (0057). Using the default categories.")
    } else {
      console.error("[equipos] the categories could not be loaded, using the default ones:", error)
    }
    return [...DEFAULT_EQUIPMENT_CATEGORIES]
  }
}

/**
 * Condition that is true when no item (deleted ones with history included) and no combo
 * uses the category. Part of the DELETE itself, so an item saved meanwhile blocks it.
 */
export function categoryUnused(id: string) {
  return sql`NOT EXISTS (SELECT 1 FROM equipment_item i WHERE i.category = ${id})
    AND NOT EXISTS (SELECT 1 FROM equipment_combo_part p WHERE p.category = ${id})`
}
