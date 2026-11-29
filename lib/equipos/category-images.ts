import { R2_BASE_URL } from "@/lib/media/r2-url"

/** Categorías mostradas en el catálogo público de /equipos, en orden.
 *  "otros" se omite a propósito. Compartidas con el chatbot
 *  (lib/chat/interactive-content.ts) para que sus tarjetas no diverjan del
 *  catálogo real. */
export const PUBLIC_EQUIPMENT_CATEGORIES = [
  "casco",
  "arnes",
  "crashpad",
  "gatos",
  "botas",
  "carpa",
] as const

export type PublicEquipmentCategory = (typeof PUBLIC_EQUIPMENT_CATEGORIES)[number]

/** Imagen representativa por categoría (R2), la misma que muestra /equipos. */
export const EQUIPMENT_CATEGORY_IMAGES: Record<PublicEquipmentCategory, string | null> = {
  casco: `${R2_BASE_URL}/Equipos/Casco%201.png`,
  arnes: `${R2_BASE_URL}/Equipos/arnes-black-diamond-azul-1793726151946.jpg`,
  crashpad: `${R2_BASE_URL}/Equipos/crashpad-grande-doble-1793726205684.jpg`,
  gatos: `${R2_BASE_URL}/Equipos/Gatos%20Full.png`,
  botas: `${R2_BASE_URL}/Equipos/1000279163-1794342223883.jpg`,
  carpa: `${R2_BASE_URL}/Equipos/carpa-simond-mt500-1793733232477.jpg`,
}
