import { EQUIPMENT_CATEGORY_IMAGES } from "@/lib/equipos/category-images"

/**
 * Which R2 files may be deleted as garbage. Only names created by
 * uploadImageFromForm (`<name>-<13 digit timestamp>.<ext>`) inside these folders:
 * files added by hand never match. "Novedades/" is left out on purpose, because
 * the announcement form lets the admin reuse older images.
 */
export const CLEANABLE_PREFIXES = ["Equipos", "Guias"] as const

const PANEL_KEY = new RegExp(
  `^(?:${CLEANABLE_PREFIXES.join("|")})/[a-z0-9-]+-(\\d{13})\\.(?:jpg|png|webp|avif|gif)$`,
)

/** File name without its folder. Unique, because it carries the upload timestamp. */
export function imageFileName(key: string): string {
  return key.slice(key.lastIndexOf("/") + 1)
}

/** Images fixed in the code. The database does not know they are in use. */
const CODE_IMAGE_NAMES = new Set(
  Object.values(EQUIPMENT_CATEGORY_IMAGES).flatMap((url) =>
    url ? [decodeURIComponent(imageFileName(url))] : [],
  ),
)

export function isCleanableKey(key: string): boolean {
  return PANEL_KEY.test(key) && !CODE_IMAGE_NAMES.has(imageFileName(key))
}

/** When the panel uploaded the file, or null if the panel did not upload it. */
export function panelUploadTime(key: string): number | null {
  const match = PANEL_KEY.exec(key)
  return match ? Number(match[1]) : null
}

/** R2 key of a public URL, or null when the URL is not from our bucket. */
export function keyFromPublicUrl(
  url: string | null | undefined,
  baseUrl: string | undefined,
): string | null {
  if (!url || !baseUrl) return null
  const base = `${baseUrl.replace(/\/+$/, "")}/`
  if (!url.startsWith(base)) return null
  try {
    return decodeURIComponent(url.slice(base.length)) || null
  } catch {
    return null
  }
}
