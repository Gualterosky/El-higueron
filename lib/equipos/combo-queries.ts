import { and, asc, count, eq, inArray, isNull, ne, type SQL } from "drizzle-orm"
import { db } from "@/lib/db"
import { equipmentCombo, equipmentComboPart, equipmentComboRental, equipmentItem } from "@/lib/db/schema"
import {
  comboAvailableUnits,
  comboListPrice,
  comboPartImages,
  comboTentsPerUnit,
  partListPrice,
} from "@/lib/equipos/combos"

/** Reads of the combos (section 6.b.3 of system_architecture.md). Server only. */

export type EquipmentComboPartRow = {
  id: string
  category: string
  modelName: string
  quantity: number
  unitPrice: number
}

export type EquipmentComboRow = {
  id: string
  name: string
  price: number
  imageUrl: string | null
  details: string | null
  active: boolean
  showInReservations: boolean
  parts: EquipmentComboPartRow[]
  /** How many times it has been rented (rentals of this combo that still exist). */
  rentalCount: number
}

async function loadParts(comboIds: string[]): Promise<Map<string, EquipmentComboPartRow[]>> {
  const byCombo = new Map<string, EquipmentComboPartRow[]>()
  if (comboIds.length === 0) return byCombo
  const rows = await db
    .select()
    .from(equipmentComboPart)
    .where(inArray(equipmentComboPart.comboId, comboIds))
    .orderBy(asc(equipmentComboPart.position))
  for (const row of rows) {
    const list = byCombo.get(row.comboId) ?? []
    list.push({
      id: row.id,
      category: row.category,
      modelName: row.modelName,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
    })
    byCombo.set(row.comboId, list)
  }
  return byCombo
}

/** Every combo that was not deleted, with its parts, for the admin/staff panel. */
export async function getAllEquipmentCombos(): Promise<EquipmentComboRow[]> {
  const combos = await db
    .select()
    .from(equipmentCombo)
    .where(isNull(equipmentCombo.deletedAt))
    .orderBy(asc(equipmentCombo.name))
  const ids = combos.map((combo) => combo.id)
  const [parts, rentals] = await Promise.all([
    loadParts(ids),
    ids.length
      ? db
          .select({ comboId: equipmentComboRental.comboId, total: count() })
          .from(equipmentComboRental)
          .where(inArray(equipmentComboRental.comboId, ids))
          .groupBy(equipmentComboRental.comboId)
      : Promise.resolve([]),
  ])
  const rentalCount = new Map(rentals.map((row) => [row.comboId, row.total]))

  return combos.map((combo) => ({
    id: combo.id,
    name: combo.name,
    price: combo.price,
    imageUrl: combo.imageUrl,
    details: combo.details,
    active: combo.active,
    showInReservations: combo.showInReservations,
    parts: parts.get(combo.id) ?? [],
    rentalCount: rentalCount.get(combo.id) ?? 0,
  }))
}

export type ReservableCombo = {
  id: string
  name: string
  /** Price of one combo per night (COP). */
  price: number
  /** The same objects one by one, per night; null if a model has no price. */
  listPrice: number | null
  imageUrl: string | null
  /** Pictures of the objects it includes, for the mosaic shown without imageUrl. */
  partImages: string[]
  details: string | null
  parts: EquipmentComboPartRow[]
  /** Most combos one booking can ask for: usable items of each model / units it needs. */
  maxUnits: number
  tentsPerUnit: number
}

export type PublicCombo = ReservableCombo & {
  /** Combos that can go out right now, counting only available items. */
  availableNow: number
  /** Normal price of one unit of each part, in the order of `parts`; null = no price. */
  partListPrices: (number | null)[]
}

/**
 * Combos the camping form offers: active, marked "show in reservations", not deleted,
 * and with enough usable items (not in maintenance) for at least one unit. Like the
 * tents, an item rented today still counts: the booking is for another date.
 */
export async function getReservableCombos(): Promise<ReservableCombo[]> {
  return loadActiveCombos(eq(equipmentCombo.showInReservations, true))
}

/** Combos of the public /equipos page: every active one that is not stopped by maintenance. */
export async function getPublicCombos(): Promise<PublicCombo[]> {
  return loadActiveCombos()
}

async function loadActiveCombos(onlyIf?: SQL): Promise<PublicCombo[]> {
  const combos = await db
    .select()
    .from(equipmentCombo)
    .where(and(isNull(equipmentCombo.deletedAt), eq(equipmentCombo.active, true), onlyIf))
    .orderBy(asc(equipmentCombo.price), asc(equipmentCombo.name))
  if (combos.length === 0) return []

  const [parts, items] = await Promise.all([
    loadParts(combos.map((combo) => combo.id)),
    db
      .select({
        category: equipmentItem.category,
        name: equipmentItem.name,
        price: equipmentItem.price,
        imageUrl: equipmentItem.imageUrl,
        status: equipmentItem.status,
      })
      .from(equipmentItem)
      .where(and(isNull(equipmentItem.deletedAt), ne(equipmentItem.status, "mantenimiento"))),
  ])
  const availableItems = items.filter((item) => item.status === "disponible")

  return combos
    .map((combo) => {
      const comboParts = parts.get(combo.id) ?? []
      return {
        id: combo.id,
        name: combo.name,
        price: combo.price,
        listPrice: comboListPrice(comboParts, items),
        imageUrl: combo.imageUrl,
        partImages: combo.imageUrl ? [] : comboPartImages(comboParts, items),
        details: combo.details,
        parts: comboParts,
        maxUnits: comboAvailableUnits(comboParts, items),
        availableNow: comboAvailableUnits(comboParts, availableItems),
        partListPrices: comboParts.map((part) => partListPrice(part, items)),
        tentsPerUnit: comboTentsPerUnit(comboParts),
      }
    })
    .filter((combo) => combo.parts.length > 0 && combo.maxUnits > 0)
}
