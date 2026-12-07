import { POST_CATEGORIES, type PostCategory } from "@/lib/posts/shared"

/** Tabs and filter of `/admin/publicaciones`, read from the address. Safe for the browser. */

export const ADMIN_POST_TABS = ["muro", "camping", "boulder", "equipos"] as const
export type AdminPostTab = (typeof ADMIN_POST_TABS)[number]

export type CategoryFilter = "all" | PostCategory

export type AdminPostTabCounts = Record<AdminPostTab, { total: number; incidents: number }>

export function parseAdminPostTab(value: unknown): AdminPostTab {
  return (ADMIN_POST_TABS as readonly unknown[]).includes(value) ? (value as AdminPostTab) : "muro"
}

export function parseCategoryFilter(value: unknown): CategoryFilter {
  return (POST_CATEGORIES as readonly unknown[]).includes(value) ? (value as PostCategory) : "all"
}

/** Address values of a tab and filter; the defaults are left out so the link stays short. */
export function adminPostsQuery(tab: AdminPostTab, category: CategoryFilter): Record<string, string> {
  const query: Record<string, string> = {}
  if (tab !== "muro") query.tab = tab
  if (category !== "all") query.category = category
  return query
}
