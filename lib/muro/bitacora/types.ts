import type { MuroRouteMeta } from "@/lib/muro/routes"

export const WALL_INAUGURATION_DATE = "2024-09-14"
export const WALL_INITIAL_BOLT_TYPE = "acero_inoxidable"

export const ANCHOR_TYPES = ["acero_inoxidable", "acero_galvanizado"] as const
export type AnchorType = (typeof ANCHOR_TYPES)[number]

export function isAnchorType(value: unknown): value is AnchorType {
  return typeof value === "string" && (ANCHOR_TYPES as readonly string[]).includes(value)
}

export const MAX_BOLT_NUMBER = 60
export const MAX_NOTES_LENGTH = 1000

/** Number of bolts of a route, or null when `anchors` is "Por definir". */
export function getRouteBoltCount(route: Pick<MuroRouteMeta, "anchors">): number | null {
  const count = Number.parseInt(route.anchors, 10)
  return Number.isInteger(count) && count > 0 ? count : null
}

/** Visible id of a bolt, e.g. ("MBS02", 5) → "MBS02-C05". */
export function formatBoltId(routeId: string, boltNumber: number): string {
  return `${routeId}-C${String(boltNumber).padStart(2, "0")}`
}
