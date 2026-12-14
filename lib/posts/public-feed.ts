import { and, asc, count, desc, eq, getTableColumns, like, ne, notInArray, or, sql, type SQL } from "drizzle-orm"
import { db as appDb } from "@/lib/db"
import { boulderPost, campingPost, climbPost, communityPost, equipmentPost } from "@/lib/db/schema"
import { COMMUNITY_ACTIVITIES, isCommunityActivity } from "@/lib/comunidad/shared"
import { bogotaToday } from "@/lib/date"
import { FEED_PAGE_SIZE } from "@/lib/posts/feed-types"
import { normalizePostCategory, type PostCategory } from "@/lib/posts/shared"
import { categoryWhere, incidentPriority } from "@/lib/posts/sql"

/**
 * Public publication lists, one page at a time. Filters, order and counts run in
 * the database, so they cover every post and not only the ones on screen.
 * Hidden posts never leave it, and neither does the author's contact.
 */

type Deps = { db: Pick<typeof appDb, "select"> }
const defaultDeps: Deps = { db: appDb }

type PostFilters = {
  /** Route or boulder ids; empty = every post. */
  ids?: string[]
  category?: PostCategory
  offset?: number
}

const { contactInfo: _muroInfo, contactId: _muroId, ...muroColumns } = getTableColumns(climbPost)
const { contactInfo: _boulderInfo, contactId: _boulderId, ...boulderColumns } = getTableColumns(boulderPost)
const { contactInfo: _campingInfo, contactId: _campingId, ...campingColumns } = getTableColumns(campingPost)
const { contactInfo: _equipmentInfo, contactId: _equipmentId, ...equipmentColumns } = getTableColumns(equipmentPost)
const { contactInfo: _communityInfo, contactId: _communityId, ...communityColumns } = getTableColumns(communityPost)

/** Posts tagged with `routeId` or one of its sub-levels (e.g. "MBS14-5.9"), in the legacy
 *  `routeId` column or in `routeIds` (see the note in schema.ts). */
function taggedWithRoute(routeId: string) {
  return or(
    eq(climbPost.routeId, routeId),
    like(climbPost.routeId, `${routeId}-%`),
    sql`EXISTS (
      SELECT 1 FROM unnest(${climbPost.routeIds}) AS rid
      WHERE rid = ${routeId} OR rid LIKE ${routeId + "-%"}
    )`,
  )
}

/** Same for boulders: legacy `boulderName` or the newer `problemIds`. */
function taggedWithBoulder(boulderId: string) {
  return or(
    eq(boulderPost.boulderName, boulderId),
    sql`EXISTS (
      SELECT 1 FROM unnest(${boulderPost.problemIds}) AS pid
      WHERE pid = ${boulderId} OR pid LIKE ${boulderId + "-%"}
    )`,
  )
}

type CategoryTable = typeof climbPost | typeof boulderPost | typeof campingPost

/** "All" shows incidents first; a single category is newest first. */
function postOrder(table: CategoryTable, category?: PostCategory): SQL[] {
  return [
    ...(category ? [] : [desc(incidentPriority(table.category, table.urgencyLevel))]),
    desc(table.createdAt),
    desc(table.id),
  ]
}

function categoryCounts(rows: { category: string; total: number }[]) {
  const counts: Record<string, number> = {}
  for (const row of rows) {
    const category = normalizePostCategory(row.category)
    counts[category] = (counts[category] ?? 0) + row.total
  }
  return counts
}

export async function getMuroFeed({ ids = [], category, offset = 0 }: PostFilters = {}, { db }: Deps = defaultDeps) {
  const visible = and(ne(climbPost.status, "hidden"), ids.length ? or(...ids.map(taggedWithRoute)) : undefined)
  const [rows, totals] = await Promise.all([
    db.select(muroColumns).from(climbPost)
      .where(and(visible, categoryWhere(climbPost.category, category ?? "all")))
      .orderBy(...postOrder(climbPost, category)).limit(FEED_PAGE_SIZE).offset(offset),
    db.select({ category: climbPost.category, total: count() }).from(climbPost).where(visible)
      .groupBy(climbPost.category),
  ])
  return { rows, counts: categoryCounts(totals) }
}

export async function getBoulderFeed({ ids = [], category, offset = 0 }: PostFilters = {}, { db }: Deps = defaultDeps) {
  const visible = and(ne(boulderPost.status, "hidden"), ids.length ? or(...ids.map(taggedWithBoulder)) : undefined)
  const [rows, totals] = await Promise.all([
    db.select(boulderColumns).from(boulderPost)
      .where(and(visible, categoryWhere(boulderPost.category, category ?? "all")))
      .orderBy(...postOrder(boulderPost, category)).limit(FEED_PAGE_SIZE).offset(offset),
    db.select({ category: boulderPost.category, total: count() }).from(boulderPost).where(visible)
      .groupBy(boulderPost.category),
  ])
  return { rows, counts: categoryCounts(totals) }
}

export async function getCampingFeed({ category, offset = 0 }: PostFilters = {}, { db }: Deps = defaultDeps) {
  const visible = ne(campingPost.status, "hidden")
  const [rows, totals] = await Promise.all([
    db.select(campingColumns).from(campingPost)
      .where(and(visible, categoryWhere(campingPost.category, category ?? "all")))
      .orderBy(...postOrder(campingPost, category)).limit(FEED_PAGE_SIZE).offset(offset),
    db.select({ category: campingPost.category, total: count() }).from(campingPost).where(visible)
      .groupBy(campingPost.category),
  ])
  return { rows, counts: categoryCounts(totals) }
}

/** Equipment comments are all reviews. */
export async function getEquipmentFeed({ offset = 0 }: { offset?: number } = {}, { db }: Deps = defaultDeps) {
  const visible = ne(equipmentPost.status, "hidden")
  const [rows, [totals]] = await Promise.all([
    db.select(equipmentColumns).from(equipmentPost).where(visible)
      .orderBy(desc(equipmentPost.createdAt), desc(equipmentPost.id)).limit(FEED_PAGE_SIZE).offset(offset),
    db.select({ total: count() }).from(equipmentPost).where(visible),
  ])
  return { rows, counts: { review: totals.total } as Record<string, number> }
}

/**
 * Community plans: the upcoming ones first, soonest first; then the cancelled and
 * past ones, most recent first (the same "open" as getCommunityDisplayStatus).
 */
export async function getCommunityFeed(
  { activity, offset = 0, today = bogotaToday() }: { activity?: string; offset?: number; today?: string } = {},
  { db }: Deps = defaultDeps,
) {
  const visible = ne(communityPost.status, "hidden")
  // An activity nobody knows counts as "otro".
  const ofActivity = !activity
    ? undefined
    : activity === "otro"
      ? notInArray(communityPost.activity, COMMUNITY_ACTIVITIES.filter((value) => value !== "otro"))
      : eq(communityPost.activity, activity)
  const open = sql`(${communityPost.eventStatus} <> 'cancelled' and ${communityPost.eventDate} >= ${today})`
  const [rows, totals] = await Promise.all([
    db.select(communityColumns).from(communityPost).where(and(visible, ofActivity))
      .orderBy(
        desc(open),
        asc(sql`case when ${open} then ${communityPost.eventDate} end`),
        desc(communityPost.eventDate),
        desc(communityPost.id),
      )
      .limit(FEED_PAGE_SIZE).offset(offset),
    db.select({ activity: communityPost.activity, total: count() }).from(communityPost).where(visible)
      .groupBy(communityPost.activity),
  ])
  const counts: Record<string, number> = {}
  for (const row of totals) {
    const key = isCommunityActivity(row.activity) ? row.activity : "otro"
    counts[key] = (counts[key] ?? 0) + row.total
  }
  return { rows, counts }
}
