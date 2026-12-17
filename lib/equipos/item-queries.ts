import { and, asc, desc, eq, isNotNull, isNull, max, min, ne } from "drizzle-orm"
import { db } from "@/lib/db"
import { equipmentComboRental, equipmentItem, equipmentItemRental } from "@/lib/db/schema"
import type { PublicEquipmentItem } from "@/lib/equipos/public-catalog"
import { formatEquipmentItemCode } from "@/lib/equipos/types"

export type EquipmentItemRow = {
  id: string
  seq: number
  code: string
  name: string
  category: string
  talla: string | null
  price: number | null
  imageUrl: string | null
  /** Free notes to keep in mind (e.g. a tent's measurements); null = none. */
  details: string | null
  status: string
}

export type EquipmentItemRentalRow = {
  id: string
  itemId: string
  itemCode: string
  itemName: string
  itemCategory: string
  itemTalla: string | null
  /** Daily price when it was rented (the item's current one if none was saved). */
  itemPrice: number | null
  itemImageUrl: string | null
  rentedAt: string
  returnedAt: Date | null
  createdAt: Date
  /** null = rented alone; otherwise the combo rental it belongs to. */
  comboRentalId: string | null
  /** Combo name on the day of the rental (copy), null when rented alone. */
  comboName: string | null
  comboId: string | null
  /** The item's own price that day when it went in a combo (itemPrice is its share). */
  listPrice: number | null
}

/** Full item-level inventory (ordered by code, without deleted items), for the admin/staff panel. */
export async function getAllEquipmentItems(): Promise<EquipmentItemRow[]> {
  const rows = await db
    .select()
    .from(equipmentItem)
    .where(isNull(equipmentItem.deletedAt))
    .orderBy(asc(equipmentItem.seq))

  return rows.map((item) => ({
    id: item.id,
    seq: item.seq,
    code: formatEquipmentItemCode(item.seq),
    name: item.name,
    category: item.category,
    talla: item.talla,
    price: item.price,
    imageUrl: item.imageUrl,
    details: item.details,
    status: item.status,
  }))
}

export type EquipmentCategoryPriceRange = {
  category: string
  minPrice: number
  maxPrice: number
}

/** Precio mínimo/máximo por categoría (solo items con precio definido).
 *  Se usa en /tarifas para mostrar el rango "min - max". */
export async function getEquipmentCategoryPriceRanges(): Promise<Map<string, EquipmentCategoryPriceRange>> {
  const rows = await db
    .select({
      category: equipmentItem.category,
      minPrice: min(equipmentItem.price),
      maxPrice: max(equipmentItem.price),
    })
    .from(equipmentItem)
    .where(and(isNotNull(equipmentItem.price), isNull(equipmentItem.deletedAt)))
    .groupBy(equipmentItem.category)

  const ranges = new Map<string, EquipmentCategoryPriceRange>()
  for (const { category, minPrice, maxPrice } of rows) {
    if (minPrice == null || maxPrice == null) continue
    ranges.set(category, { category, minPrice, maxPrice })
  }
  return ranges
}

export type CampingTentInfo = {
  /** Cheapest defined daily price among tents; null = not defined yet. */
  pricePerNight: number | null
  /** Tents not in maintenance. The most one booking can ask for; claim_camping_nights
   *  (migration 0038) also checks how many are already held on each night. */
  maxTents: number
  /** Names of those tents as written in the inventory, without repeats (e.g. "Simond MT500"). */
  names: string[]
}

/** Tent rental info for the camping reservation form. Null when there are no tents. */
export async function getCampingTentInfo(): Promise<CampingTentInfo | null> {
  try {
    const rows = await db
      .select({ name: equipmentItem.name, price: equipmentItem.price, status: equipmentItem.status })
      .from(equipmentItem)
      .where(and(eq(equipmentItem.category, "carpa"), isNull(equipmentItem.deletedAt)))
      .orderBy(asc(equipmentItem.seq))

    const usable = rows.filter((row) => row.status !== "mantenimiento")
    if (usable.length === 0) return null
    const prices = rows.map((row) => row.price).filter((price): price is number => price != null)
    return {
      pricePerNight: prices.length ? Math.min(...prices) : null,
      maxTents: usable.length,
      names: [...new Set(usable.map((row) => row.name.trim()).filter(Boolean))],
    }
  } catch (error) {
    console.error("[equipos] getCampingTentInfo failed:", error)
    return null
  }
}

/** Inventory for the public catalog page (buildPublicCatalog): without deleted items,
 *  items in maintenance, or the private notes. */
export async function getPublicEquipmentItems(): Promise<PublicEquipmentItem[]> {
  return db
    .select({
      category: equipmentItem.category,
      name: equipmentItem.name,
      talla: equipmentItem.talla,
      price: equipmentItem.price,
      imageUrl: equipmentItem.imageUrl,
      status: equipmentItem.status,
    })
    .from(equipmentItem)
    .where(and(ne(equipmentItem.status, "mantenimiento"), isNull(equipmentItem.deletedAt)))
    .orderBy(asc(equipmentItem.seq))
}

/** All item rental movements (newest date first) with the rented item joined in,
 *  including rentals of deleted items. */
export async function getAllEquipmentItemRentals(): Promise<EquipmentItemRentalRow[]> {
  const rows = await db
    .select({
      id: equipmentItemRental.id,
      itemId: equipmentItemRental.itemId,
      itemSeq: equipmentItem.seq,
      itemName: equipmentItem.name,
      itemCategory: equipmentItem.category,
      itemTalla: equipmentItem.talla,
      rentalPrice: equipmentItemRental.price,
      itemPrice: equipmentItem.price,
      itemImageUrl: equipmentItem.imageUrl,
      rentedAt: equipmentItemRental.rentedAt,
      returnedAt: equipmentItemRental.returnedAt,
      createdAt: equipmentItemRental.createdAt,
      comboRentalId: equipmentItemRental.comboRentalId,
      listPrice: equipmentItemRental.listPrice,
      comboName: equipmentComboRental.comboName,
      comboId: equipmentComboRental.comboId,
    })
    .from(equipmentItemRental)
    .innerJoin(equipmentItem, eq(equipmentItemRental.itemId, equipmentItem.id))
    .leftJoin(equipmentComboRental, eq(equipmentItemRental.comboRentalId, equipmentComboRental.id))
    .orderBy(
      desc(equipmentItemRental.rentedAt),
      desc(equipmentItemRental.createdAt),
      asc(equipmentItem.seq),
    )

  return rows.map((row) => ({
    id: row.id,
    itemId: row.itemId,
    itemCode: formatEquipmentItemCode(row.itemSeq),
    itemName: row.itemName,
    itemCategory: row.itemCategory,
    itemTalla: row.itemTalla,
    itemPrice: row.rentalPrice ?? row.itemPrice,
    itemImageUrl: row.itemImageUrl,
    rentedAt: row.rentedAt,
    returnedAt: row.returnedAt,
    createdAt: row.createdAt,
    comboRentalId: row.comboRentalId,
    comboName: row.comboName,
    comboId: row.comboId,
    listPrice: row.listPrice,
  }))
}