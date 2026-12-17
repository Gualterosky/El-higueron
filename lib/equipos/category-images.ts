import { R2_BASE_URL } from "@/lib/media/r2-url"

/** Imagen fija por categoría (R2): la usan el inicio y el chatbot. En /equipos solo
 *  la muestran los pies de gato y las categorías cuyos objetos no tienen foto. Las
 *  categorías agregadas desde el panel no tienen. */
export const EQUIPMENT_CATEGORY_IMAGES: Record<string, string | undefined> = {
  casco: `${R2_BASE_URL}/Equipos/Casco%201.png`,
  arnes: `${R2_BASE_URL}/Equipos/arnes-black-diamond-azul-1793726151946.jpg`,
  crashpad: `${R2_BASE_URL}/Equipos/crashpad-grande-doble-1793726205684.jpg`,
  gatos: `${R2_BASE_URL}/Equipos/Gatos%20Full.png`,
  botas: `${R2_BASE_URL}/Equipos/1000279163-1794342223883.jpg`,
  carpa: `${R2_BASE_URL}/Equipos/carpa-simond-mt500-1793733232477.jpg`,
}
