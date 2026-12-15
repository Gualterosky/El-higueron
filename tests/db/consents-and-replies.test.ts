import { test } from "node:test"
import assert from "node:assert/strict"
import { createTestDb } from "../helpers/test-db"
import { climbPost, communityPost, postReply, privacyConsent } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

test("a consent is recorded once per subject, purpose and notice version", async (t) => {
  const { db, close } = await createTestDb()
  t.after(close)
  const consent = (id: string, purpose: string, policyVersion = "v1") =>
    db.insert(privacyConsent).values({ id, subjectType: "comunidad", subjectId: "p1", purpose, policyVersion })
      .onConflictDoNothing()

  await consent("1", "data_processing")
  await consent("2", "data_processing")
  // A community post records two different authorizations: both stay.
  await consent("3", "public_contact")
  await consent("4", "data_processing", "v2")

  const rows = await db.select({ id: privacyConsent.id }).from(privacyConsent)
  assert.deepEqual(rows.map((row) => row.id).sort(), ["1", "3", "4"])
})

test("deleting a post deletes its replies, and only its replies", async (t) => {
  const { db, close } = await createTestDb()
  t.after(close)
  await db.insert(climbPost).values({
    id: "same", authorName: "Ana", ascentDate: "2026-12-01", routeId: "", comment: "hola", contactInfo: "x", rating: 5,
  })
  await db.insert(communityPost).values({
    id: "other", authorName: "Ana", contactInfo: "x", activity: "camping", eventDate: "2027-01-01",
  })
  const reply = (id: string, postType: string, postId: string) =>
    ({ id, postType, postId, authorName: "Luis", comment: "respuesta", contactInfo: "x" })
  await db.insert(postReply).values([
    reply("gone", "muro", "same"),
    // Another family may reuse the id: its replies are not touched.
    reply("kept-family", "boulder", "same"),
    reply("kept-post", "comunidad", "other"),
  ])

  await db.delete(climbPost).where(eq(climbPost.id, "same"))

  const left = await db.select({ id: postReply.id }).from(postReply)
  assert.deepEqual(left.map((row) => row.id).sort(), ["kept-family", "kept-post"])
})
