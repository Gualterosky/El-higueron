import { test } from "node:test"
import assert from "node:assert/strict"
import { createTestDb } from "../helpers/test-db"
import type { db as appDb } from "@/lib/db"
import { communityPost } from "@/lib/db/schema"
import { deleteOldPlanContacts } from "@/lib/comunidad/cleanup"

test("the contact of a plan is deleted 30 days after its date, not before", async (t) => {
  const { db, close } = await createTestDb()
  t.after(close)
  const plan = (id: string, eventDate: string, eventStatus = "open") => ({
    id,
    authorName: "Ana",
    contactInfo: "3001234567",
    activity: "camping",
    eventDate,
    eventStatus,
  })
  await db.insert(communityPost).values([
    plan("old", "2026-01-01"),
    plan("old-cancelled", "2026-01-01", "cancelled"),
    plan("day-30", "2026-03-02"),
    plan("day-31", "2026-03-01"),
    plan("future", "2026-12-01", "cancelled"),
  ])
  // 1 April 2026 in Colombia: 30 days before is 2 March.
  const now = new Date("2026-04-01T12:00:00Z")

  assert.equal(await deleteOldPlanContacts({ db: db as unknown as typeof appDb }, now), 3)
  const rows = await db.select({ id: communityPost.id, contactInfo: communityPost.contactInfo }).from(communityPost)
  const kept = rows.filter((row) => row.contactInfo !== "").map((row) => row.id)
  assert.deepEqual(kept.sort(), ["day-30", "future"])
  assert.equal(await deleteOldPlanContacts({ db: db as unknown as typeof appDb }, now), 0)
})
