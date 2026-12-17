"use server"

import { randomUUID } from "crypto"
import { refresh } from "next/cache"
import { after } from "next/server"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/lib/db"
import { equipmentCombo, equipmentComboPart, equipmentComboRental, equipmentItem } from "@/lib/db/schema"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { getModeratorSession } from "@/lib/auth/guards"
import { deleteImageIfUnused } from "@/lib/storage/unused-images"
import { hasDatabaseError } from "@/lib/reservas/db-errors"
import { ITEM_DETAILS_MAX_LENGTH } from "@/lib/equipos/types"
import {
  COMBO_MAX_PARTS,
  COMBO_MAX_QUANTITY,
  itemMatchesPart,
  modelKey,
  validateComboDefinition,
  type ComboDefinitionError,
} from "@/lib/equipos/combos"

/**
 * Server actions of the combos (section 6.b.3 of system_architecture.md). Every one
 * checks getModeratorSession() (admin + staff), like the item actions.
 */

export type ComboActionError =
  | "unauthorized"
  | "validation"
  | "not_found"
  | "not_available"
  | "model_not_found"
  | "future_date"
  | "failed"
  | ComboDefinitionError

export type ComboActionResult = { ok: true; id: string } | { ok: false; error: ComboActionError }
export type ComboSimpleResult = { ok: true } | { ok: false; error: ComboActionError }

const MAX_PRICE = 100_000_000

const comboSchema = z.object({
  name: z.string().trim().min(2).max(80),
  price: z.number().int().min(0).max(MAX_PRICE),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  details: z.string().trim().max(ITEM_DETAILS_MAX_LENGTH).optional().nullable(),
  active: z.boolean(),
  showInReservations: z.boolean(),
  parts: z
    .array(
      z.object({
        // parseCombo checks that the model (category + name) is in the inventory.
        category: z.string().trim().min(1).max(60),
        modelName: z.string().trim().min(1).max(80),
        quantity: z.number().int().min(1).max(COMBO_MAX_QUANTITY),
        unitPrice: z.number().int().min(0).max(MAX_PRICE),
      }),
    )
    .min(1)
    .max(COMBO_MAX_PARTS),
})

export type EquipmentComboInput = z.infer<typeof comboSchema>

function revalidateEquipmentPaths() {
  refresh()
}

/** Parses the input and checks the combo rules and that each model is in the inventory. */
async function parseCombo(
  input: EquipmentComboInput,
): Promise<{ ok: true; data: EquipmentComboInput } | { ok: false; error: ComboActionError }> {
  const parsed = comboSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const data = parsed.data
  const ruleError = validateComboDefinition(data)
  if (ruleError) return { ok: false, error: ruleError }

  const items = await db
    .select({ category: equipmentItem.category, name: equipmentItem.name })
    .from(equipmentItem)
    .where(and(
      isNull(equipmentItem.deletedAt),
      inArray(equipmentItem.category, [...new Set(data.parts.map((part) => part.category))]),
    ))
  const known = new Set(items.map((item) => modelKey(item.category, item.name)))
  if (data.parts.some((part) => !known.has(modelKey(part.category, part.modelName)))) {
    return { ok: false, error: "model_not_found" }
  }
  return { ok: true, data }
}

function partRows(comboId: string, data: EquipmentComboInput) {
  return data.parts.map((part, position) => ({
    id: randomUUID(),
    comboId,
    position,
    category: part.category,
    modelName: part.modelName,
    quantity: part.quantity,
    unitPrice: part.unitPrice,
  }))
}

export async function createEquipmentComboAction(input: EquipmentComboInput): Promise<ComboActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const parsed = await parseCombo(input)
    if (!parsed.ok) return parsed
    const { data } = parsed
    const id = randomUUID()
    // batch() runs as one transaction: the combo never exists without its parts.
    await db.batch([
      db.insert(equipmentCombo).values({
        id,
        name: data.name,
        price: data.price,
        imageUrl: data.imageUrl || null,
        details: data.details || null,
        active: data.active,
        showInReservations: data.showInReservations,
      }),
      db.insert(equipmentComboPart).values(partRows(id, data)),
    ])
    revalidateEquipmentPaths()
    return { ok: true, id }
  } catch (error) {
    console.error("[equipos] createEquipmentComboAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/** Changes apply to the rentals and bookings made from now on; past ones keep their copy. */
export async function updateEquipmentComboAction(
  id: string,
  input: EquipmentComboInput,
): Promise<ComboSimpleResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const [current] = await db
      .select({ imageUrl: equipmentCombo.imageUrl })
      .from(equipmentCombo)
      .where(and(eq(equipmentCombo.id, id), isNull(equipmentCombo.deletedAt)))
    if (!current) return { ok: false, error: "not_found" }

    const parsed = await parseCombo(input)
    if (!parsed.ok) return parsed
    const { data } = parsed

    await db.batch([
      db
        .update(equipmentCombo)
        .set({
          name: data.name,
          price: data.price,
          imageUrl: data.imageUrl || null,
          details: data.details || null,
          active: data.active,
          showInReservations: data.showInReservations,
          updatedAt: new Date(),
        })
        .where(eq(equipmentCombo.id, id)),
      db.delete(equipmentComboPart).where(eq(equipmentComboPart.comboId, id)),
      db.insert(equipmentComboPart).values(partRows(id, data)),
    ])
    revalidateEquipmentPaths()
    if (current.imageUrl !== (data.imageUrl || null)) {
      after(() => deleteImageIfUnused(current.imageUrl))
    }
    return { ok: true }
  } catch (error) {
    console.error("[equipos] updateEquipmentComboAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/** The two switches of the list: usable in the panel, and offered in camping bookings. */
export async function setEquipmentComboFlagsAction(
  id: string,
  flags: { active?: boolean; showInReservations?: boolean },
): Promise<ComboSimpleResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }
  const parsed = z
    .object({ active: z.boolean().optional(), showInReservations: z.boolean().optional() })
    .safeParse(flags)
  if (!parsed.success || (parsed.data.active === undefined && parsed.data.showInReservations === undefined)) {
    return { ok: false, error: "validation" }
  }

  try {
    const updated = await db
      .update(equipmentCombo)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(equipmentCombo.id, id), isNull(equipmentCombo.deletedAt)))
      .returning({ id: equipmentCombo.id })
    if (updated.length === 0) return { ok: false, error: "not_found" }
    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] setEquipmentComboFlagsAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/**
 * A combo that was rented is hidden (its rentals keep their copy of the name); one
 * that never was is erased with its parts. Bookings keep their own copy either way.
 */
export async function deleteEquipmentComboAction(id: string): Promise<ComboSimpleResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const hasRentals = sql`EXISTS (SELECT 1 FROM equipment_combo_rental r WHERE r.combo_id = ${id})`
    const hidden = await db
      .update(equipmentCombo)
      .set({ deletedAt: new Date(), active: false, showInReservations: false, updatedAt: new Date() })
      .where(and(eq(equipmentCombo.id, id), isNull(equipmentCombo.deletedAt), hasRentals))
      .returning({ id: equipmentCombo.id })
    if (hidden.length === 0) {
      const [erased] = await db
        .delete(equipmentCombo)
        .where(and(eq(equipmentCombo.id, id), isNull(equipmentCombo.deletedAt), sql`NOT ${hasRentals}`))
        .returning({ imageUrl: equipmentCombo.imageUrl })
      if (!erased) return { ok: false, error: "not_found" }
      after(() => deleteImageIfUnused(erased.imageUrl))
    }
    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] deleteEquipmentComboAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

const comboRentalSchema = z.object({
  comboId: z.string().min(1).max(100),
  rentedAt: isoDateSchema,
  // One line per physical item: which part it fills and the amount charged for it.
  lines: z
    .array(
      z.object({
        partId: z.string().min(1).max(100),
        itemId: z.string().min(1).max(100),
        price: z.number().int().min(0).max(MAX_PRICE),
      }),
    )
    .min(2)
    .max(COMBO_MAX_PARTS * COMBO_MAX_QUANTITY),
})

export type ComboRentalInput = z.infer<typeof comboRentalSchema>

/**
 * Rents a combo. The amount of each item starts as the combo's split but can be changed
 * for this rental; what was charged is the sum. Every item goes out or none does
 * (rent_equipment_combo, migration 0042).
 */
export async function createComboRentalAction(input: ComboRentalInput): Promise<ComboActionResult> {
  const session = await getModeratorSession()
  if (!session) return { ok: false, error: "unauthorized" }

  const parsed = comboRentalSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const { comboId, rentedAt, lines } = parsed.data
  if (rentedAt > bogotaToday()) return { ok: false, error: "future_date" }
  const itemIds = lines.map((line) => line.itemId)
  if (new Set(itemIds).size !== itemIds.length) return { ok: false, error: "validation" }

  try {
    const [combo] = await db
      .select({ id: equipmentCombo.id, active: equipmentCombo.active })
      .from(equipmentCombo)
      .where(and(eq(equipmentCombo.id, comboId), isNull(equipmentCombo.deletedAt)))
    if (!combo) return { ok: false, error: "not_found" }
    if (!combo.active) return { ok: false, error: "not_available" }

    const [parts, items] = await Promise.all([
      db.select().from(equipmentComboPart).where(eq(equipmentComboPart.comboId, comboId)),
      db
        .select({ id: equipmentItem.id, category: equipmentItem.category, name: equipmentItem.name })
        .from(equipmentItem)
        .where(and(inArray(equipmentItem.id, itemIds), isNull(equipmentItem.deletedAt))),
    ])
    // Each part gets exactly its units, and each item is of that part's model.
    const itemsById = new Map(items.map((item) => [item.id, item]))
    for (const part of parts) {
      const partLines = lines.filter((line) => line.partId === part.id)
      if (partLines.length !== part.quantity) return { ok: false, error: "validation" }
      for (const line of partLines) {
        const item = itemsById.get(line.itemId)
        if (!item) return { ok: false, error: "not_available" }
        if (!itemMatchesPart(item, part)) return { ok: false, error: "validation" }
      }
    }
    if (lines.some((line) => !parts.some((part) => part.id === line.partId))) {
      return { ok: false, error: "validation" }
    }

    const id = randomUUID()
    const textArray = (values: string[]) => sql`ARRAY[${sql.join(values.map((value) => sql`${value}`), sql`, `)}]::text[]`
    const intArray = (values: number[]) => sql`ARRAY[${sql.join(values.map((value) => sql`${value}`), sql`, `)}]::integer[]`
    await db.execute(sql`
      SELECT rent_equipment_combo(
        ${id}, ${comboId}, ${rentedAt}, ${session.user.id},
        ${textArray(itemIds)}, ${intArray(lines.map((line) => line.price))},
        ${textArray(lines.map(() => randomUUID()))}
      )
    `)

    revalidateEquipmentPaths()
    return { ok: true, id }
  } catch (error) {
    if (hasDatabaseError(error, "equipment_not_available")) return { ok: false, error: "not_available" }
    if (hasDatabaseError(error, "equipment_combo_unavailable")) return { ok: false, error: "not_available" }
    if (hasDatabaseError(error, "equipment_combo_invalid")) return { ok: false, error: "validation" }
    console.error("[equipos] createComboRentalAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/** Marks every item of the combo that is still out as returned. */
export async function markComboRentalReturnedAction(comboRentalId: string): Promise<ComboSimpleResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const result = await db.execute(sql`
      WITH closed AS (
        UPDATE equipment_item_rental SET returned_at = now()
        WHERE combo_rental_id = ${comboRentalId} AND returned_at IS NULL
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
    console.error("[equipos] markComboRentalReturnedAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/**
 * Cancels the whole combo: its rentals are erased and the items still out are freed.
 * A single item of a combo cannot be cancelled alone, because the price was split
 * among all of them.
 */
export async function cancelComboRentalAction(comboRentalId: string): Promise<ComboSimpleResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const result = await db.execute(sql`
      WITH removed AS (
        DELETE FROM equipment_item_rental WHERE combo_rental_id = ${comboRentalId}
        RETURNING item_id, returned_at
      ), freed AS (
        UPDATE ${equipmentItem} SET status = 'disponible', updated_at = now()
        WHERE id IN (SELECT item_id FROM removed WHERE returned_at IS NULL)
      ), gone AS (
        DELETE FROM ${equipmentComboRental} WHERE id = ${comboRentalId}
        RETURNING id
      )
      SELECT id FROM gone
    `)
    if (result.rows.length === 0) return { ok: false, error: "not_found" }
    revalidateEquipmentPaths()
    return { ok: true }
  } catch (error) {
    console.error("[equipos] cancelComboRentalAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
