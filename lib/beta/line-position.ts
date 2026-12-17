import { TOPO_PATHS, type TopoPoint } from "@/lib/muro/topo"

/**
 * Beta sobre la línea (system_architecture.md, section 45): where a tip sits on the drawn line of a
 * route. `progress` goes from 0 (foot of the route) to 100 (its anchor) and is measured along the
 * traced points of the topo, so 50 is the middle of the line and not the middle of the height.
 */

export const MIN_PROGRESS = 0
export const MAX_PROGRESS = 100

export function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return MIN_PROGRESS
  return Math.min(MAX_PROGRESS, Math.max(MIN_PROGRESS, Math.round(progress)))
}

/** Point of the photo (712 x 904 px) at `progress` of the line; null for an unknown route. */
export function pointAtProgress(routeId: string, progress: number): TopoPoint | null {
  const points = TOPO_PATHS[routeId]
  if (!points || points.length === 0) return null
  if (points.length === 1) return points[0]

  const lengths = points.slice(1).map((point, index) => Math.hypot(point[0] - points[index][0], point[1] - points[index][1]))
  const total = lengths.reduce((sum, length) => sum + length, 0)
  let remaining = (clampProgress(progress) / MAX_PROGRESS) * total

  for (let index = 0; index < lengths.length; index++) {
    if (remaining <= lengths[index] || index === lengths.length - 1) {
      const ratio = lengths[index] === 0 ? 0 : Math.min(1, remaining / lengths[index])
      const [x1, y1] = points[index]
      const [x2, y2] = points[index + 1]
      return [Math.round((x1 + (x2 - x1) * ratio) * 10) / 10, Math.round((y1 + (y2 - y1) * ratio) * 10) / 10]
    }
    remaining -= lengths[index]
  }
  return points.at(-1) ?? null
}

export const TIP_KINDS = ["tip", "safety"] as const
export type TipKind = (typeof TIP_KINDS)[number]

export function isTipKind(value: unknown): value is TipKind {
  return (TIP_KINDS as readonly unknown[]).includes(value)
}

export const MAX_TIP_LENGTH = 280

export type Tip = { id: string; routeId: string; kind: TipKind; position: number; body: string; author: string; mine: boolean }

/** "A vista" hides the advice of the route and keeps what keeps people safe. */
export function visibleTips<T extends { kind: TipKind }>(tips: T[], onsight: boolean): T[] {
  return onsight ? tips.filter((tip) => tip.kind === "safety") : tips
}
