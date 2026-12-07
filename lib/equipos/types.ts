/**
 * Vocabulary shared between the admin/staff equipment panel and the server
 * actions for the item-level inventory. `equipment_item.status` and
 * `equipment_item.category` are plain `text` columns (not pgEnum, same design
 * decision as `reservation`), so this list is the only thing keeping the
 * values consistent — see system_architecture.md section 3 for the reasoning.
 */

export const EQUIPMENT_ITEM_CATEGORIES = [
  "arnes",
  "gatos",
  "crashpad",
  "casco",
  "botas",
  "carpa",
  "otros",
] as const

export type EquipmentItemCategory = (typeof EQUIPMENT_ITEM_CATEGORIES)[number]

export function isEquipmentItemCategory(value: string): value is EquipmentItemCategory {
  return (EQUIPMENT_ITEM_CATEGORIES as readonly string[]).includes(value)
}

/**
 * "Combo" is shown in the panel as one more category (filters and the "Agregar objeto"
 * selector), but it is not a physical item: combos live in `equipment_combo` and group
 * models of the categories above. Never stored in `equipment_item.category`.
 */
export const COMBO_CATEGORY = "combo" as const

/** Categories offered by the panel's selectors: the physical ones plus "combo". */
export const EQUIPMENT_PANEL_CATEGORIES = [
  ...EQUIPMENT_ITEM_CATEGORIES.filter((category) => category !== "otros"),
  COMBO_CATEGORY,
  "otros",
] as const

export type EquipmentPanelCategory = (typeof EQUIPMENT_PANEL_CATEGORIES)[number]

export const EQUIPMENT_ITEM_STATUSES =["disponible", "rentado", "mantenimiento"] as const

export type EquipmentItemStatus = (typeof EQUIPMENT_ITEM_STATUSES)[number]

export function isEquipmentItemStatus(value: string): value is EquipmentItemStatus {
  return (EQUIPMENT_ITEM_STATUSES as readonly string[]).includes(value)
}

/**
 * What every rental tent is, by the owner's decision (2026-12-06): a three-season tent for
 * two people. The inventory only stores the tent's name, so change this if a different
 * kind of tent is added. The reservation form shows it and suggests one tent per two people.
 */
export const RENTAL_TENT = { people: 2, seasons: 3 } as const

/** Tents a group needs if they share them, two people per tent. */
export function tentsNeededFor(people: number): number {
  return Math.max(1, Math.ceil(people / RENTAL_TENT.people))
}

/** Longest text accepted in an item's "details" notes (form textarea and server action). */
export const ITEM_DETAILS_MAX_LENGTH = 5000

/** User-facing sequential code: 1 → "001", 12 → "012", 1000 → "1000". */
export function formatEquipmentItemCode(seq: number): string {
  return String(seq).padStart(3, "0")
}