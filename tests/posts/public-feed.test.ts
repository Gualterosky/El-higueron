import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import { boulderPost, climbPost, communityPost } from "@/lib/db/schema"
import { getBoulderFeed, getCommunityFeed, getMuroFeed } from "@/lib/posts/public-feed"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** The public lists: filters, order, counts and pages run in the database. */

let db: TestDb
let close: () => Promise<void>

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())
beforeEach(async () => {
  for (const table of [climbPost, boulderPost, communityPost]) await db.delete(table)
})

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute))

function climb(id: string, minute: number, extra: Partial<typeof climbPost.$inferInsert> = {}) {
  return {
    id, routeId: "MBS01", routeIds: ["MBS01"], authorName: "Ana", comment: "x", contactInfo: "a@b.co",
    ascentDate: "2026-01-01", rating: 5, status: "approved", createdAt: at(minute), ...extra,
  }
}

test("pages of 20 with incidents first; hidden posts and contacts never leave", async () => {
  await db.insert(climbPost).values([
    ...Array.from({ length: 25 }, (_, index) => climb(`r${index}`, index)),
    climb("old-incident", -10, { category: "incident", urgencyLevel: "critical", rating: 0 }),
    climb("new-incident", 40, { category: "incident", urgencyLevel: "low", rating: 0 }),
    climb("hidden", 50, { status: "hidden" }),
  ])

  const first = await getMuroFeed({}, { db })
  assert.deepEqual(first.rows.slice(0, 3).map((row) => row.id), ["old-incident", "new-incident", "r24"])
  assert.equal(first.rows.length, 20)
  assert.deepEqual(first.counts, { review: 25, incident: 2 })
  assert.equal("contactInfo" in first.rows[0], false)

  const second = await getMuroFeed({ offset: 20 }, { db })
  assert.equal(second.rows.length, 7)
  assert.equal(new Set([...first.rows, ...second.rows].map((row) => row.id)).size, 27)

  const incidents = await getMuroFeed({ category: "incident" }, { db })
  assert.deepEqual(incidents.rows.map((row) => row.id), ["new-incident", "old-incident"])
})

test("the route filter covers sub-levels and also narrows the counts", async () => {
  await db.insert(climbPost).values([
    climb("a", 1),
    climb("b", 2, { routeId: "MBS14-5.9", routeIds: ["MBS14-5.9"] }),
    climb("c", 3, { routeId: "MBS02", routeIds: ["MBS02", "MBS14"] }),
  ])
  const feed = await getMuroFeed({ ids: ["MBS14"] }, { db })
  assert.deepEqual(feed.rows.map((row) => row.id), ["c", "b"])
  assert.deepEqual(feed.counts, { review: 2 })
  assert.equal((await getMuroFeed({ ids: ["MBS14", "MBS01"] }, { db })).rows.length, 3)
})

test("boulders are found by the old name column and by their problems", async () => {
  const base = { authorName: "Ana", comment: "x", contactInfo: "a@b.co", routeName: "PP01", visitDate: "2026-01-01", rating: 4 }
  await db.insert(boulderPost).values([
    { ...base, id: "legacy", boulderName: "BLDR01", createdAt: at(1) },
    { ...base, id: "multi", boulderName: "BLDR02", problemIds: ["BLDR02-PP01", "BLDR01-PP02"], createdAt: at(2) },
    { ...base, id: "other", boulderName: "BLDR03", createdAt: at(3) },
  ])
  const feed = await getBoulderFeed({ ids: ["BLDR01"] }, { db })
  assert.deepEqual(feed.rows.map((row) => row.id), ["multi", "legacy"])
})

test("community: upcoming plans soonest first, then past and cancelled, newest first", async () => {
  const plan = (id: string, eventDate: string, extra: Partial<typeof communityPost.$inferInsert> = {}) => ({
    id, authorName: "Ana", contactInfo: "a@b.co", activity: "camping", eventDate, status: "approved", ...extra,
  })
  await db.insert(communityPost).values([
    plan("past-old", "2026-01-01"),
    plan("past-recent", "2026-03-01"),
    plan("cancelled", "2026-09-01", { eventStatus: "cancelled" }),
    plan("later", "2026-08-01"),
    plan("today", "2026-06-01", { activity: "boulder" }),
    plan("odd", "2026-07-01", { activity: "parapente" }),
    plan("hidden", "2026-06-02", { status: "hidden" }),
  ])
  const feed = await getCommunityFeed({ today: "2026-06-01" }, { db })
  assert.deepEqual(feed.rows.map((row) => row.id), ["today", "odd", "later", "cancelled", "past-recent", "past-old"])
  assert.deepEqual(feed.counts, { camping: 4, boulder: 1, otro: 1 })
  assert.equal("contactInfo" in feed.rows[0], false)

  const other = await getCommunityFeed({ activity: "otro", today: "2026-06-01" }, { db })
  assert.deepEqual(other.rows.map((row) => row.id), ["odd"])
})
