import { MURO_ROUTES } from "@/lib/muro/routes"

/** "12m" -> {min: 12, max: 12}; "8-16m" -> {min: 8, max: 16}; "Por definir" -> null. */
export function parseHeightMeters(height: string): { min: number; max: number } | null {
  const numbers = height.match(/\d+(?:[.,]\d+)?/g)?.map((value) => Number(value.replace(",", ".")))
  if (!numbers || numbers.length === 0) return null
  return { min: Math.min(...numbers), max: Math.max(...numbers) }
}

/** "9" -> 9; "Por definir" -> null. */
export function parseAnchorCount(anchors: string): number | null {
  const value = Number.parseInt(anchors, 10)
  return Number.isFinite(value) && value > 0 ? value : null
}

/** Height of the tallest route of the wall: the scale of every profile. */
export const WALL_MAX_HEIGHT = Math.max(
  ...MURO_ROUTES.map((route) => parseHeightMeters(route.height)?.max ?? 0),
)

/**
 * Approximate height (m) of each bolt, bottom to top. The catalog only knows how many bolts a
 * route has, not where they are, so they are spread evenly from about an eighth of the route to
 * its anchor. The page says so ("aproximado").
 */
export function boltHeights(count: number, meters: number): number[] {
  if (count <= 0 || meters <= 0) return []
  if (count === 1) return [meters]
  const first = meters * 0.12
  return Array.from({ length: count }, (_, index) => first + ((meters - first) * index) / (count - 1))
}
