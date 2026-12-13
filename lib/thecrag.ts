/** theCrag (thecrag.com), the climbing guide and logbook where the wall is listed.
 *  Only plain links: no API, no embeds, nothing copied (section 17 of
 *  system_architecture.md). Node ids come from the owner (2026-12-12). */

/** Areas on theCrag: the Bendito Sea wall (inside the Choachí crag) and the boulder zone. */
export const THECRAG_AREAS = {
  muro: "9753139032",
  boulder: "13431990894",
} as const

export type TheCragArea = keyof typeof THECRAG_AREAS

const THECRAG_BASE = "https://www.thecrag.com"

/** "es" → Spanish interface (es/escalar), anything else → English (en/climbing). */
function localePath(locale: string): string {
  return locale === "es" ? "es/escalar" : "en/climbing"
}

/** Page of an area or a route on theCrag, in the visitor's language. */
export function getTheCragUrl(kind: "area" | "route", nodeId: string, locale: string): string {
  return `${THECRAG_BASE}/${localePath(locale)}/colombia/${kind}/${nodeId}`
}

export function getTheCragAreaUrl(area: TheCragArea, locale: string): string {
  return getTheCragUrl("area", THECRAG_AREAS[area], locale)
}
