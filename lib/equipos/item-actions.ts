"use server"

import { randomUUID } from "crypto"
import { refresh } from "next/cache"
import { after } from "next/server"
import { and, eq, isNotNull, isNull, max, ne, sql } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/lib/db"
import { equipmentItem, equipmentItemRental } from "@/lib/db/schema"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { getModeratorSession } from "@/lib/auth/guards"
import { deleteImageIfUnused } from "@/lib/storage/unused-images"
import { ITEM_DETAILS_MAX_LENGTH } from "@/lib/equipos/types"
import { getEquipmentCategories } from "@/lib/equipos/category-queries"
import { normalizeModelName } from "@/lib/equipos/combos"

/**
 * Server actions for the new item-level equipment inventory (added 2026-11).
 * Every mutation verifies getModeratorSession() (admin + staff) — see
 * system_architecture.md section 4. Image upload reuses
 * `uploadEquipmentImageAction` from lib/equipos/actions.ts.
 */

export type ItemActionError =
  | "unauthorized"
  | "validation"
  | "seq_taken"
  | "seq_deleted"
  | "not_found"
  | "not_available"
  | "rented"
  | "future_date"
  | "in_combo"
  | "failed"

export type EquipmentItemActionResult =
  | { ok: true; id: string }
  | { ok: false; error: ItemActionError }

export type ItemSimpleActionResult = { ok: true } | { ok: false; error: ItemActionError }

function revalidateEquipmentPaths() {
  refresh()
}

const itemSchema = z.object({
  name: z.string().trim().min(2).max(80),
  // Must also be one of getEquipmentCategories(); see parseItem.
  category: z.string().trim().min(1).max(60),
  seq: z.number().int().min(1).max(1_000_000).optional().nullable(),
  talla: z.string().trim().max(40).optional().nullable(),
  price: z.number().int().min(0).max(100_000_000).optional().nullable(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  // Free notes (e.g. a tent's measurements). The panel's textarea uses the same limit.
  details: z.string().trim().max(ITEM_DETAILS_MAX_LENGTH).optional().nullable(),
})

export type EquipmentItemInput = z.infer<typeof itemSchema>

/** Checks the input and its category. The size is dropped in categories without sizes. */
async function parseItem(input: EquipmentItemInput): Promise<EquipmentItemInput | null> {
  const parsed = itemSchema.safeParse(input)
  if (!parsed.success) return null
  const category = (await getEquipmentCategories()).find(({ id }) => id === parsed.data.category)
  if (!category) return null
  return { ...parsed.data, talla: category.hasSizes ? parsed.data.talla || null : null }
}

/** Deleted items that keep their rental history also keep their code. */
async function seqConflict(seq: number): Promise<"seq_taken" | "seq_deleted" | null> {
  const [row] = await db
    .select({ deletedAt: equipmentItem.deletedAt })
    .from(equipmentItem)
    .where(eq(equipmentItem.seq, seq))
    .limit(1)
  if (!row) return null
  return row.deletedAt ? "seq_deleted" : "seq_taken"
}

async function itemExists(id: string): Promise<boolean> {
  const rows = await db
    .select({ id: equipmentItem.id })
    .from(equipmentItem)
    .where(and(eq(equipmentItem.id, id), isNull(equipmentItem.deletedAt)))
    .limit(1)
  return rows.length > 0
}

export async function createEquipmentItemAction(
  input: EquipmentItemInput,
): Promise<EquipmentItemActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const data = await parseItem(input)
    if (!data) return { ok: false, error: "validation" }

    let seq = data.seq
    if (seq == null) {
      const [row] = await db.select({ value: max(equipmentItem.seq) }).from(equipmentItem)
      seq = (row?.value ?? 0) + 1
    }

    const conflict = await seqConflict(seq)
    if (conflict) return { ok: false, error: conflict }

    const id = randomUUID()
    await db.insert(equipmentItem).values({
      id,
      seq,
      name: data.name,
      category: data.category,
      talla: data.talla ?? null,
      price: data.price ?? null,
      imageUrl: data.imageUrl || null,
      details: data.details || null,
      status: "disponible",
    })

    revalidateEquipmentPaths()
    return { ok: true, id }
  } catch (error) {
    console.error("[equipos] createEquipmentItemAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function updateEquipmentItemAction(
  id: string,
  input: EquipmentItemInput,
): Promise<ItemSimpleActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const data = await parseItem(input)
    if (!data) return { ok: false, error: "validation" }

    const [current] = await db
      .select({
        seq: equipmentItem.seq,
        imageUrl: equipmentItem.imageUrl,
        name: equipmentItem.name,
        category: equipmentItem.category,
      })
      .from(equipmentItem)
      .where(and(eq(equipmentItem.id, id), isNull(equipmentItem.deletedAt)))

    if (!current) return { ok: false, error: "not_found" }

    const seq = data.seq ?? current.seq
    if (seq !== current.seq) {
      const conflict = await seqConflict(seq)
      if (conflict) return { ok: false, error: conflict }
    }

    // Combos name their parts by model (category + item name). When the last item of a
    // model is renamed, its combo parts follow the new name instead of being left empty.
    const modelChanged =
      current.category !== data.category ||
      normalizeModelName(current.name) !== normalizeModelName(data.name)
    const followRename = modelChanged
      ? [
          db.execute(sql`
            UPDATE equipment_combo_part SET category = ${data.category}, model_name = ${data.name}
            WHERE category = ${current.category}
              AND regexp_replace(lower(btrim(model_name)), '[[:space:]]+', ' ', 'g') = ${normalizeModelName(current.name)}
              AND NOT EXISTS (
                SELECT 1 FROM equipment_item i
                WHERE i.id <> ${id} AND i.deleted_at IS NULL AND i.category = ${current.category}
                  AND regexp_replace(lower(btrim(i.name)), '[[:space:]]+', ' ', 'g') = ${normalizeModelName(current.name)}
              )
          `),
        ]
      : []

    // Before the price changes, rentals saved without one keep the price the item
    // had until now (no effect when it had none). batch() runs as one transaction.
    await db.batch([
      db
        .update(equipmentItemRental)
        .set({ price: sql`(SELECT i.price FROM equipment_item i WHERE i.id = ${id})` })
        .where(and(eq(equipmentItemRental.itemId, id), isNull(equipmentItemRental.price))),
      db
        .update(equipmentItem)
        .set({
          seq,
          name: data.name,
          category: data.category,
          talla: data.talla ?? null,
          price: data.price ?? null,
          imageUrl: data.imageUrl || null,
          details: data.details || null,
          updatedAt: new Date(),
        })
        .where(and(eq(equipmentItem.id, id), isNull(equipmentItem.deletedAt))),
      ...followRename,
    ])

    revalidateEquipmentPaths()
    if (current.imageUrl !== (data.imageUrl || null)) {
      after(() => deleteImageIfUnused(current.imageUrl))
    }
    return { ok: true }
  } catch (error) {
    console.error("[equipos] updateEquipmentItemAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function deleteEquipmentItemAction(id: string): Promise<ItemSimpleActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    // Only items in the inventory and not with a client. The condition is part of
    // both statements so a rental registered meanwhile blocks the deletion.
    const deletable = and(
      eq(equipmentItem.id, id),
      isNull(equipmentItem.deletedAt),
      ne(equipmentItem.status, "rentado"),
    )
    const hasRentals = sql`EXISTS (SELECT 1 FROM equipment_item_rental r WHERE r.item_id = ${id})`

    // Erasing the row would erase its rentals too (FK cascade), so an item with
    // history is only hidden (and keeps its photo); one that was never rented is
    // erased, and so is its photo if nothing else uses it.
    const hidden = await db
      .update(equipmentItem)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(deletable, hasRentals))
      .returning({ id: equipmentItem.id })
    if (hidden.length === 0) {
      const [erased] = await db
        .delete(equipmentItem)
        .where(and(deletable, sql`NOT ${hasRentals}`))
        .returning({ imageUrl: equipmentItem.imageUrl })
      if (!erased) {
        return { ok: false, error: (await itemExists(id)) ? "rented" : "not_found" }
      }
      after(() => deleteImageIfUnused(erased.imageUrl))
    }

    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] deleteEquipmentItemAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function setEquipmentItemMaintenanceAction(
  id: string,
  maintenance: boolean,
): Promise<ItemSimpleActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    // A rented item can't change here; it must be returned first. The condition
    // is part of the UPDATE so a rental registered meanwhile is never overwritten.
    const updated = await db
      .update(equipmentItem)
      .set({
        status: maintenance ? "mantenimiento" : "disponible",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(equipmentItem.id, id),
          isNull(equipmentItem.deletedAt),
          ne(equipmentItem.status, "rentado"),
        ),
      )
      .returning({ id: equipmentItem.id })

    if (updated.length === 0) {
      return { ok: false, error: (await itemExists(id)) ? "not_available" : "not_found" }
    }

    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] setEquipmentItemMaintenanceAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

const rentalSchema = z.object({
  itemId: z.string().min(1).max(100),
  rentedAt: isoDateSchema,
})

export type EquipmentItemRentalInput = z.infer<typeof rentalSchema>

export async function createEquipmentItemRentalAction(
  input: EquipmentItemRentalInput,
): Promise<EquipmentItemActionResult> {
  const session = await getModeratorSession()
  if (!session) return { ok: false, error: "unauthorized" }

  const parsed = rentalSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const { itemId, rentedAt } = parsed.data
  if (rentedAt > bogotaToday()) return { ok: false, error: "future_date" }

  try {
    const id = randomUUID()
    // neon-http has no interactive transactions: claiming the item and inserting
    // the rental in one statement is what prevents renting it twice.
    const result = await db.execute(sql`
      WITH claimed AS (
        UPDATE ${equipmentItem} SET status = 'rentado', updated_at = now()
        WHERE id = ${itemId} AND status = 'disponible' AND deleted_at IS NULL
        RETURNING id, price
      )
      INSERT INTO ${equipmentItemRental} (id, item_id, rented_at, price, registered_by_user_id)
      SELECT ${id}, claimed.id, ${rentedAt}, claimed.price, ${session.user.id} FROM claimed
      RETURNING id
    `)

    if (result.rows.length === 0) {
      return { ok: false, error: (await itemExists(itemId)) ? "not_available" : "not_found" }
    }

    revalidateEquipmentPaths()
    return { ok: true, id }
  } catch (error) {
    console.error("[equipos] createEquipmentItemRentalAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function markEquipmentItemRentalReturnedAction(
  rentalId: string,
): Promise<ItemSimpleActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    // Only an active rental frees the item: repeating the click must not change
    // the return date nor free an item that has been rented again.
    const result = await db.execute(sql`
      WITH closed AS (
        UPDATE ${equipmentItemRental} SET returned_at = now()
        WHERE id = ${rentalId} AND returned_at IS NULL
        RETURNING item_id
      ), freed AS (
        UPDATE ${equipmentItem} SET status = 'disponible', updated_at = now()
        WHERE id IN (SELECT item_id FROM closed)
      )
      SELECT item_id FROM closed
    `)

    if (result.rows.length === 0) return { ok: false, error: "not_found" }

    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] markEquipmentItemRentalReturnedAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function cancelEquipmentItemRentalAction(
  rentalId: string,
): Promise<ItemSimpleActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    // Deleting an already returned rental must not free the item: it may be
    // rented again or in maintenance. An item rented in a combo is cancelled with
    // the whole combo (cancelComboRentalAction): the price was split among them.
    const result = await db.execute(sql`
      WITH removed AS (
        DELETE FROM ${equipmentItemRental} WHERE id = ${rentalId} AND combo_rental_id IS NULL
        RETURNING item_id, returned_at
      ), freed AS (
        UPDATE ${equipmentItem} SET status = 'disponible', updated_at = now()
        WHERE id IN (SELECT item_id FROM removed WHERE returned_at IS NULL)
      )
      SELECT item_id FROM removed
    `)

    if (result.rows.length === 0) {
      const [inCombo] = await db
        .select({ id: equipmentItemRental.id })
        .from(equipmentItemRental)
        .where(and(eq(equipmentItemRental.id, rentalId), isNotNull(equipmentItemRental.comboRentalId)))
        .limit(1)
      return { ok: false, error: inCombo ? "in_combo" : "not_found" }
    }

    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] cancelEquipmentItemRentalAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
