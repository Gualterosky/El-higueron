"use server"

import { randomUUID } from "crypto"
import { refresh, updateTag } from "next/cache"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/lib/db"
import { equipmentCategory } from "@/lib/db/schema"
import { getModeratorSession } from "@/lib/auth/guards"
import {
  CATEGORY_NAME_MAX_LENGTH,
  isCategoryNameTaken,
  isDefaultCategory,
} from "@/lib/equipos/categories"
import {
  EQUIPMENT_CATEGORIES_TAG,
  categoryUnused,
  readEquipmentCategories,
} from "@/lib/equipos/category-queries"

/**
 * Server actions of the equipment categories (section 6.b.4 of system_architecture.md).
 * Every one checks getModeratorSession() (admin + staff), like the item actions.
 */

export type CategoryActionError =
  | "unauthorized"
  | "validation"
  | "name_taken"
  | "not_found"
  | "in_use"
  | "failed"

export type CategoryActionResult = { ok: true } | { ok: false; error: CategoryActionError }

const categorySchema = z.object({
  name: z.string().trim().min(2).max(CATEGORY_NAME_MAX_LENGTH),
  nameEn: z.string().trim().max(CATEGORY_NAME_MAX_LENGTH),
  hasSizes: z.boolean(),
})

export type EquipmentCategoryInput = z.infer<typeof categorySchema>

function showNewNames() {
  updateTag(EQUIPMENT_CATEGORIES_TAG)
  refresh()
}

export async function createEquipmentCategoryAction(
  input: EquipmentCategoryInput,
): Promise<CategoryActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }
  const parsed = categorySchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  try {
    if (isCategoryNameTaken(await readEquipmentCategories(), parsed.data.name)) {
      return { ok: false, error: "name_taken" }
    }
    await db.insert(equipmentCategory).values({ id: randomUUID(), ...parsed.data })
    showNewNames()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] createEquipmentCategoryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/** The id never changes, so items, combos and past rentals show the new name by themselves. */
export async function updateEquipmentCategoryAction(
  id: string,
  input: EquipmentCategoryInput,
): Promise<CategoryActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }
  const parsed = categorySchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  try {
    const categories = await readEquipmentCategories()
    if (!categories.some((category) => category.id === id)) return { ok: false, error: "not_found" }
    if (isCategoryNameTaken(categories, parsed.data.name, id)) return { ok: false, error: "name_taken" }

    if (isDefaultCategory(id)) {
      // A default category has no row until it is edited for the first time.
      await db
        .insert(equipmentCategory)
        .values({ id, ...parsed.data })
        .onConflictDoUpdate({
          target: equipmentCategory.id,
          set: { ...parsed.data, updatedAt: new Date() },
        })
    } else {
      const updated = await db
        .update(equipmentCategory)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(equipmentCategory.id, id))
        .returning({ id: equipmentCategory.id })
      if (updated.length === 0) return { ok: false, error: "not_found" }
    }
    showNewNames()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] updateEquipmentCategoryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/** Only categories added from the panel, and only while nothing uses them. */
export async function deleteEquipmentCategoryAction(id: string): Promise<CategoryActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }
  if (isDefaultCategory(id)) return { ok: false, error: "validation" }

  try {
    const erased = await db
      .delete(equipmentCategory)
      .where(and(eq(equipmentCategory.id, id), categoryUnused(id)))
      .returning({ id: equipmentCategory.id })
    if (erased.length === 0) {
      const [row] = await db
        .select({ id: equipmentCategory.id })
        .from(equipmentCategory)
        .where(eq(equipmentCategory.id, id))
      return { ok: false, error: row ? "in_use" : "not_found" }
    }
    showNewNames()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] deleteEquipmentCategoryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
