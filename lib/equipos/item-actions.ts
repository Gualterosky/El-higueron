"use server"

import { randomUUID } from "crypto"
import { revalidatePath } from "next/cache"
import { and, eq, max, ne, sql } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/lib/db"
import { equipmentItem, equipmentItemRental } from "@/lib/db/schema"
import { isoDateSchema } from "@/lib/date"
import { getModeratorSession } from "@/lib/auth/guards"
import { EQUIPMENT_ITEM_CATEGORIES } from "@/lib/equipos/types"

/**
 * Server actions for the new item-level equipment inventory (added 2026-11).
 * Every mutation verifies getModeratorSession() (admin + staff) — see
 * system_architecture.md section 4. Image upload reuses
 * `uploadEquipmentImageAction` from lib/equipos/actions.ts.
 */

type ItemActionError =
  | "unauthorized"
  | "validation"
  | "seq_taken"
  | "not_found"
  | "not_available"
  | "failed"

export type EquipmentItemActionResult =
  | { ok: true; id: string }
  | { ok: false; error: ItemActionError }

export type ItemSimpleActionResult = { ok: true } | { ok: false; error: ItemActionError }

function revalidateEquipmentPaths() {
  revalidatePath("/", "layout")
}

const itemSchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.enum(EQUIPMENT_ITEM_CATEGORIES),
  seq: z.number().int().min(1).max(1_000_000).optional().nullable(),
  talla: z.string().trim().max(40).optional().nullable(),
  price: z.number().int().min(0).max(100_000_000).optional().nullable(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
})

export type EquipmentItemInput = z.infer<typeof itemSchema>

/** Talla only makes sense for climbing shoes ("gatos") and boots ("botas"); drop it otherwise. */
function normalizeTalla(category: EquipmentItemInput["category"], talla: string | null | undefined) {
  return category === "gatos" || category === "botas" ? (talla?.trim() || null) : null
}

async function seqIsTaken(seq: number, excludeId?: string): Promise<boolean> {
  const rows = await db
    .select({ id: equipmentItem.id })
    .from(equipmentItem)
    .where(eq(equipmentItem.seq, seq))
  if (excludeId) return rows.some((row) => row.id !== excludeId)
  return rows.length > 0
}

async function itemExists(id: string): Promise<boolean> {
  const rows = await db
    .select({ id: equipmentItem.id })
    .from(equipmentItem)
    .where(eq(equipmentItem.id, id))
    .limit(1)
  return rows.length > 0
}

export async function createEquipmentItemAction(
  input: EquipmentItemInput,
): Promise<EquipmentItemActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  const parsed = itemSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const data = parsed.data

  try {
    let seq = data.seq
    if (seq == null) {
      const [row] = await db.select({ value: max(equipmentItem.seq) }).from(equipmentItem)
      seq = (row?.value ?? 0) + 1
    }

    if (await seqIsTaken(seq)) return { ok: false, error: "seq_taken" }

    const id = randomUUID()
    await db.insert(equipmentItem).values({
      id,
      seq,
      name: data.name,
      category: data.category,
      talla: normalizeTalla(data.category, data.talla),
      price: data.price ?? null,
      imageUrl: data.imageUrl || null,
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

  const parsed = itemSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const data = parsed.data

  try {
    const [current] = await db
      .select({ seq: equipmentItem.seq })
      .from(equipmentItem)
      .where(eq(equipmentItem.id, id))

    if (!current) return { ok: false, error: "not_found" }

    const seq = data.seq ?? current.seq
    if (seq !== current.seq && (await seqIsTaken(seq, id))) {
      return { ok: false, error: "seq_taken" }
    }

    await db
      .update(equipmentItem)
      .set({
        seq,
        name: data.name,
        category: data.category,
        talla: normalizeTalla(data.category, data.talla),
        price: data.price ?? null,
        imageUrl: data.imageUrl || null,
        updatedAt: new Date(),
      })
      .where(eq(equipmentItem.id, id))

    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] updateEquipmentItemAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function deleteEquipmentItemAction(id: string): Promise<ItemSimpleActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const result = await db
      .delete(equipmentItem)
      .where(eq(equipmentItem.id, id))
      .returning({ id: equipmentItem.id })

    if (result.length === 0) return { ok: false, error: "not_found" }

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
      .where(and(eq(equipmentItem.id, id), ne(equipmentItem.status, "rentado")))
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

  try {
    const id = randomUUID()
    // neon-http has no interactive transactions: claiming the item and inserting
    // the rental in one statement is what prevents renting it twice.
    const result = await db.execute(sql`
      WITH claimed AS (
        UPDATE ${equipmentItem} SET status = 'rentado', updated_at = now()
        WHERE id = ${itemId} AND status = 'disponible'
        RETURNING id
      )
      INSERT INTO ${equipmentItemRental} (id, item_id, rented_at, registered_by_user_id)
      SELECT ${id}, claimed.id, ${rentedAt}, ${session.user.id} FROM claimed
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
    // rented again or in maintenance.
    const result = await db.execute(sql`
      WITH removed AS (
        DELETE FROM ${equipmentItemRental} WHERE id = ${rentalId}
        RETURNING item_id, returned_at
      ), freed AS (
        UPDATE ${equipmentItem} SET status = 'disponible', updated_at = now()
        WHERE id IN (SELECT item_id FROM removed WHERE returned_at IS NULL)
      )
      SELECT item_id FROM removed
    `)

    if (result.rows.length === 0) return { ok: false, error: "not_found" }

    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] cancelEquipmentItemRentalAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
