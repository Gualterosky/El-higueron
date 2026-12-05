import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { Season } from "@/lib/site-settings/types"

/**
 * Reads the season icon on the server (share picture, app/[locale]/opengraph-image.tsx).
 * Paths are written out one by one on purpose: with a path built at run time, the
 * build copies the whole public/ folder (145 MB) into the function. They must match
 * SEASON_LOGOS[season].icon (tests/site-settings/season-logo-files.test.ts).
 */
export const SEASON_ICON_FILES: Record<Season, { path: string; read: () => Promise<Buffer> }> = {
  invierno: {
    path: "/logos/icono-verde.svg",
    read: () => readFile(join(process.cwd(), "public/logos/icono-verde.svg")),
  },
  verano: {
    path: "/logos/icono-amarillo.svg",
    read: () => readFile(join(process.cwd(), "public/logos/icono-amarillo.svg")),
  },
}
