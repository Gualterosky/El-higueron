/** Shapes shared by the public feeds, their "load more" action and the browser. */

export const FEED_PAGE_SIZE = 20

export type FeedKind = "muro" | "boulder" | "camping" | "comunidad" | "equipos"

/** What the visitor chose on screen. */
export type FeedFilters = {
  /** Post category, or community activity. Missing = all of them. */
  category?: string
  /** Route or boulder ids of the multi-select filter. */
  tags: string[]
}

/** Which list is on screen. */
export type FeedSource = {
  feed: FeedKind
  /** Page of one route or boulder. */
  scopeId?: string
  locale: string
}

export type FeedPage<T> = {
  posts: T[]
  /** Visible posts per category (or activity) under the current route/boulder filter. */
  counts: Record<string, number>
}

export function feedTotal(counts: Record<string, number>, category?: string): number {
  if (category) return counts[category] ?? 0
  return Object.values(counts).reduce((sum, value) => sum + value, 0)
}
