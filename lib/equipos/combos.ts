/**
 * Combos (added 2026-12): two or more models of the inventory rented together for
 * a lower price. Pure helpers shared by the panel, the server actions and the
 * camping form; see system_architecture.md section 6.b.3.
 *
 * A combo is built from *models*, not from physical items: a part says "1 × carpa
 * Simond MT500", and when the combo is rented the staff picks which physical tent
 * goes out. A model is the item's category plus its name (case and spaces ignored).
 */

/** Most parts (lines) in one combo and most units of one part. */
export const COMBO_MAX_PARTS = 10
export const COMBO_MAX_QUANTITY = 10
/** A combo groups two or more objects ("reunión entre dos o más objetos"). */
export const COMBO_MIN_UNITS = 2

export type ComboPartInput = {
  category: string
  modelName: string
  quantity: number
  /** Amount of the combo price assigned to each unit of this part (COP). */
  unitPrice: number
}

export type ComboDefinitionError =
  | "combo_no_parts"
  | "combo_too_few_units"
  | "combo_duplicate_part"
  | "combo_price_mismatch"

/** Same text for "Simond MT500 " and "simond  mt500". */
export function normalizeModelName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase()
}

export function modelKey(category: string, name: string): string {
  return `${category}::${normalizeModelName(name)}`
}

export function itemMatchesPart(
  item: { category: string; name: string },
  part: { category: string; modelName: string },
): boolean {
  return modelKey(item.category, item.name) === modelKey(part.category, part.modelName)
}

export function comboUnits(parts: Pick<ComboPartInput, "quantity">[]): number {
  return parts.reduce((sum, part) => sum + part.quantity, 0)
}

/** What the parts add up to; must be the combo price. */
export function comboAssignedTotal(parts: Pick<ComboPartInput, "quantity" | "unitPrice">[]): number {
  return parts.reduce((sum, part) => sum + part.quantity * part.unitPrice, 0)
}

/** Tents in one unit of the combo: they count against the tents of each camping night. */
export function comboTentsPerUnit(parts: Pick<ComboPartInput, "category" | "quantity">[]): number {
  return parts.reduce((sum, part) => sum + (part.category === "carpa" ? part.quantity : 0), 0)
}

/** The rules every saved combo follows. Null = valid. */
export function validateComboDefinition(input: {
  price: number
  parts: ComboPartInput[]
}): ComboDefinitionError | null {
  if (input.parts.length === 0) return "combo_no_parts"
  if (comboUnits(input.parts) < COMBO_MIN_UNITS) return "combo_too_few_units"
  const keys = new Set(input.parts.map((part) => modelKey(part.category, part.modelName)))
  if (keys.size !== input.parts.length) return "combo_duplicate_part"
  if (comboAssignedTotal(input.parts) !== input.price) return "combo_price_mismatch"
  return null
}

/**
 * Splits `price` among the parts in proportion to their normal price, in whole
 * pesos. The rounding difference goes to the first part that can take it, so the
 * total is always exact when possible. Parts without a normal price share what
 * is left equally. Returns the unit price of each part.
 */
export function splitComboPrice(
  price: number,
  parts: { quantity: number; referencePrice: number | null }[],
): number[] {
  if (parts.length === 0) return []
  const units = comboUnits(parts)
  const reference = parts.reduce((sum, part) => sum + part.quantity * (part.referencePrice ?? 0), 0)
  const weights = parts.map((part) =>
    reference > 0 ? part.quantity * (part.referencePrice ?? 0) : part.quantity,
  )
  const weightTotal = reference > 0 ? reference : units
  const unitPrices = parts.map((part, index) =>
    part.quantity > 0 ? Math.floor((price * weights[index]) / weightTotal / part.quantity) : 0,
  )
  // Hand out the remainder one unit price step at a time, starting with single units.
  let remainder = price - comboAssignedTotal(parts.map((part, i) => ({ quantity: part.quantity, unitPrice: unitPrices[i] })))
  const order = parts
    .map((part, index) => ({ index, quantity: part.quantity }))
    .filter((entry) => entry.quantity > 0)
    .sort((a, b) => a.quantity - b.quantity)
  for (const { index, quantity } of order) {
    if (remainder <= 0) break
    const steps = Math.floor(remainder / quantity)
    unitPrices[index] += steps
    remainder -= steps * quantity
  }
  return unitPrices
}

/**
 * How many units of the combo the inventory can give at once: for each part, the
 * usable items of its model divided by the units it needs. `usable` says which
 * items count (e.g. not in maintenance, or only the ones available now).
 */
export function comboAvailableUnits(
  parts: Pick<ComboPartInput, "category" | "modelName" | "quantity">[],
  items: { category: string; name: string }[],
): number {
  if (parts.length === 0) return 0
  let units = Number.POSITIVE_INFINITY
  for (const part of parts) {
    const count = items.filter((item) => itemMatchesPart(item, part)).length
    units = Math.min(units, Math.floor(count / Math.max(1, part.quantity)))
  }
  return Number.isFinite(units) ? units : 0
}

/**
 * Normal price of one unit of a part: the lowest one among the items of its model
 * (like the tent price in the camping form). Null when none has a price.
 */
export function partListPrice(
  part: Pick<ComboPartInput, "category" | "modelName">,
  items: { category: string; name: string; price: number | null }[],
): number | null {
  const prices = items.flatMap((item) =>
    item.price != null && itemMatchesPart(item, part) ? [item.price] : [],
  )
  return prices.length > 0 ? Math.min(...prices) : null
}

/**
 * Normal price of one unit of the combo: each part at the price of its model
 * (partListPrice). Null when a model has no price.
 */
export function comboListPrice(
  parts: Pick<ComboPartInput, "category" | "modelName" | "quantity">[],
  items: { category: string; name: string; price: number | null }[],
): number | null {
  let total = 0
  for (const part of parts) {
    const price = partListPrice(part, items)
    if (price == null) return null
    total += part.quantity * price
  }
  return total
}

/** The saving of each part is shown in steps of this many pesos, so prices look clean. */
const SAVING_STEP = 500

/**
 * Prices the public card shows next to each part (all its units together): the normal one
 * and, when the combo is cheaper, the one inside the combo. The real saving (normal total
 * minus combo price) is spread over the parts in proportion to their normal price, so the
 * amounts always add up to the combo price. This is only how the discount is presented:
 * the share each item gets in the accounts is still `unitPrice`, set in the panel.
 */
export function comboPartPrices(
  comboPrice: number,
  parts: { quantity: number; listPrice: number | null }[],
): { normal: number | null; inCombo: number | null }[] {
  const normals = parts.map((part) => (part.listPrice == null ? null : part.quantity * part.listPrice))
  const total = normals.reduce<number>((sum, normal) => sum + (normal ?? 0), 0)
  const saving = total - comboPrice
  if (normals.includes(null) || saving <= 0) return normals.map((normal) => ({ normal, inCombo: null }))

  const exact = normals.map((normal) => (saving * (normal ?? 0)) / total)
  const savings = exact.map((value) => Math.floor(value / SAVING_STEP) * SAVING_STEP)
  let left = saving - savings.reduce((sum, value) => sum + value, 0)
  // What is left goes step by step to the parts that lost most in the rounding.
  const order = exact.map((_, index) => index).sort((a, b) => exact[b] - savings[b] - (exact[a] - savings[a]))
  for (const index of order) {
    const step = Math.min(SAVING_STEP, left, (normals[index] ?? 0) - savings[index])
    savings[index] += step
    left -= step
  }
  return normals.map((normal, index) => ({
    normal,
    inCombo: normal != null && savings[index] > 0 ? normal - savings[index] : null,
  }))
}

/** Most pictures in the mosaic a combo shows when it has no picture of its own. */
export const COMBO_MOSAIC_MAX = 4

/**
 * Pictures of what a combo includes, for the mosaic shown when the combo has no
 * picture of its own: one per part, in the combo's order, taken from the first
 * item of that model that has a picture. Repeated pictures count once.
 */
export function comboPartImages(
  parts: Pick<ComboPartInput, "category" | "modelName">[],
  items: { category: string; name: string; imageUrl: string | null }[],
): string[] {
  const images: string[] = []
  for (const part of parts) {
    const url = items.find((item) => item.imageUrl && itemMatchesPart(item, part))?.imageUrl
    if (url && !images.includes(url)) images.push(url)
    if (images.length === COMBO_MOSAIC_MAX) break
  }
  return images
}

/** Visible name of a part:"Carpa de acampar Simond MT500"; "otros" shows only the name. */
export function comboPartLabel(categoryLabel: string, category: string, name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return categoryLabel
  return category === "otros" ? trimmed : `${categoryLabel} ${trimmed}`
}
