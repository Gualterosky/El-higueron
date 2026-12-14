import { and, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"
import { db as appDb } from "@/lib/db"
import {
  boulderPost,
  campingPost,
  climbPost,
  equipmentPost,
  postReply,
  type BoulderPost,
  type CampingPost,
  type ClimbPost,
  type EquipmentPost,
  type PostReply,
} from "@/lib/db/schema"
import { loadPage, type PageInfo } from "@/lib/pagination"
import { categoryWhere, incidentPriority } from "@/lib/posts/sql"
import {
  normalizePostCategory,
  type PostCategory,
  type PostType,
} from "@/lib/posts/shared"
import type { AdminPostTab, AdminPostTabCounts, CategoryFilter } from "@/lib/posts/admin-tabs"

/**
 * Admin moderation list (`/admin/publicaciones`), one tab and one page at a time
 * (section 32.8 of system_architecture.md). Sorting and the category filter run in SQL
 * with the same rules the panel used in the browser before.
 */

type Deps = { db: Pick<typeof appDb, "select"> }
const defaultDeps: Deps = { db: appDb }

type Rows =
  | { tab: "muro"; rows: ClimbPost[] }
  | { tab: "camping"; rows: CampingPost[] }
  | { tab: "boulder"; rows: BoulderPost[] }
  | { tab: "equipos"; rows: EquipmentPost[] }

export type AdminPostsPage = PageInfo &
  Rows & {
    category: CategoryFilter
    /** Posts of the tab per category, before the filter (legacy categories count as review). */
    categoryCounts: Partial<Record<PostCategory, number>>
    /** Every reply (any status) of the posts on this page. */
    replies: PostReply[]
  }


async function categoryCountsOf(
  { db }: Deps,
  table: typeof climbPost | typeof campingPost | typeof boulderPost,
): Promise<Partial<Record<PostCategory, number>>> {
  const rows = await db
    .select({ category: table.category, total: count() })
    .from(table)
    .groupBy(table.category)
  const counts: Partial<Record<PostCategory, number>> = {}
  for (const row of rows) {
    const category = normalizePostCategory(row.category)
    counts[category] = (counts[category] ?? 0) + row.total
  }
  return counts
}

/** Replies of a set of posts, for the moderation panels (includes the private contact). */
export async function getAdminRepliesByPosts(
  postType: PostType,
  postIds: string[],
  { db }: Deps = defaultDeps,
): Promise<PostReply[]> {
  if (postIds.length === 0) return []
  return db
    .select()
    .from(postReply)
    .where(and(eq(postReply.postType, postType), inArray(postReply.postId, postIds)))
    .orderBy(desc(postReply.createdAt))
}

export async function getAdminPostTabCounts(deps: Deps = defaultDeps): Promise<AdminPostTabCounts> {
  const { db } = deps
  const incidents = (column: AnyPgColumn) =>
    sql<number>`count(*) filter (where ${column} = 'incident')`.mapWith(Number)
  const [[muro], [camping], [boulder], [equipos]] = await Promise.all([
    db.select({ total: count(), incidents: incidents(climbPost.category) }).from(climbPost),
    db.select({ total: count(), incidents: incidents(campingPost.category) }).from(campingPost),
    db.select({ total: count(), incidents: incidents(boulderPost.category) }).from(boulderPost),
    db.select({ total: count() }).from(equipmentPost),
  ])
  return {
    muro: muro ?? { total: 0, incidents: 0 },
    camping: camping ?? { total: 0, incidents: 0 },
    boulder: boulder ?? { total: 0, incidents: 0 },
    equipos: { total: equipos?.total ?? 0, incidents: 0 },
  }
}

export async function getAdminPostsPage(
  input: { tab: AdminPostTab; category?: CategoryFilter; page?: number },
  deps: Deps = defaultDeps,
): Promise<AdminPostsPage> {
  const { db } = deps
  const page = input.page ?? 1
  // Equipment posts have no category: the filter does not apply to them.
  const category = input.tab === "equipos" ? "all" : (input.category ?? "all")

  switch (input.tab) {
    case "muro": {
      const where = categoryWhere(climbPost.category, category)
      const [result, categoryCounts] = await Promise.all([
        loadPage(
          page,
          async () => (await db.select({ total: count() }).from(climbPost).where(where))[0]?.total ?? 0,
          (limit, offset) =>
            db
              .select()
              .from(climbPost)
              .where(where)
              .orderBy(desc(incidentPriority(climbPost.category, climbPost.urgencyLevel)), desc(climbPost.createdAt), desc(climbPost.id))
              .limit(limit)
              .offset(offset),
        ),
        categoryCountsOf(deps, climbPost),
      ])
      const replies = await getAdminRepliesByPosts("muro", result.rows.map((p) => p.id), deps)
      return { ...result, tab: "muro", category, categoryCounts, replies }
    }
    case "camping": {
      const where = categoryWhere(campingPost.category, category)
      const [result, categoryCounts] = await Promise.all([
        loadPage(
          page,
          async () => (await db.select({ total: count() }).from(campingPost).where(where))[0]?.total ?? 0,
          (limit, offset) =>
            db
              .select()
              .from(campingPost)
              .where(where)
              .orderBy(desc(incidentPriority(campingPost.category, campingPost.urgencyLevel)), desc(campingPost.createdAt), desc(campingPost.id))
              .limit(limit)
              .offset(offset),
        ),
        categoryCountsOf(deps, campingPost),
      ])
      const replies = await getAdminRepliesByPosts("camping", result.rows.map((p) => p.id), deps)
      return { ...result, tab: "camping", category, categoryCounts, replies }
    }
    case "boulder": {
      const where = categoryWhere(boulderPost.category, category)
      const [result, categoryCounts] = await Promise.all([
        loadPage(
          page,
          async () => (await db.select({ total: count() }).from(boulderPost).where(where))[0]?.total ?? 0,
          (limit, offset) =>
            db
              .select()
              .from(boulderPost)
              .where(where)
              .orderBy(desc(incidentPriority(boulderPost.category, boulderPost.urgencyLevel)), desc(boulderPost.createdAt), desc(boulderPost.id))
              .limit(limit)
              .offset(offset),
        ),
        categoryCountsOf(deps, boulderPost),
      ])
      const replies = await getAdminRepliesByPosts("boulder", result.rows.map((p) => p.id), deps)
      return { ...result, tab: "boulder", category, categoryCounts, replies }
    }
    case "equipos": {
      const result = await loadPage(
        page,
        async () => (await db.select({ total: count() }).from(equipmentPost))[0]?.total ?? 0,
        (limit, offset) =>
          db
            .select()
            .from(equipmentPost)
            .orderBy(desc(equipmentPost.createdAt), desc(equipmentPost.id))
            .limit(limit)
            .offset(offset),
      )
      const replies = await getAdminRepliesByPosts("equipos", result.rows.map((p) => p.id), deps)
      return { ...result, tab: "equipos", category, categoryCounts: {}, replies }
    }
  }
}
