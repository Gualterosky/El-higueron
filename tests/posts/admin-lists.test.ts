import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import type { db as appDb } from "@/lib/db"
import { campingPost, chatMessage, chatSession, climbPost, equipmentPost, postReply } from "@/lib/db/schema"
import { getAdminPostTabCounts, getAdminPostsPage } from "@/lib/posts/admin-queries"
import { getChatSessionsPage } from "@/lib/chat/chat-queries"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Panel lists one page at a time (section 32.8 of system_architecture.md), on a real Postgres. */

let db: TestDb
let close: () => Promise<void>
const deps = () => ({ db: db as unknown as typeof appDb })

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

beforeEach(async () => {
  for (const table of [postReply, climbPost, campingPost, equipmentPost, chatMessage, chatSession]) {
    await db.delete(table)
  }
})

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000)

function climb(id: string, minutes: number, category = "review", urgencyLevel: string | null = null) {
  return {
    id,
    authorName: id,
    ascentDate: "2026-12-01",
    routeId: "",
    comment: "Comentario de prueba",
    contactInfo: "ana@prueba.test",
    rating: category === "review" ? 5 : 0,
    category,
    urgencyLevel,
    createdAt: minutesAgo(minutes),
  }
}

test("incidents come first, the most urgent first; the rest newest first", async () => {
  await db.insert(climbPost).values([
    climb("reseña-nueva", 1),
    climb("incidente-bajo", 50, "incident", "low"),
    climb("incidente-sin-urgencia", 5, "incident", null),
    climb("incidente-critico", 100, "incident", "critical"),
    climb("consejo", 2, "tip"),
    climb("incidente-alto", 30, "incident", "high"),
  ])

  const result = await getAdminPostsPage({ tab: "muro" }, deps())
  assert.equal(result.tab, "muro")
  assert.deepEqual(
    result.rows.map((p) => p.id),
    ["incidente-critico", "incidente-alto", "incidente-sin-urgencia", "incidente-bajo", "reseña-nueva", "consejo"],
  )
  assert.equal(result.total, 6)
})

test("the review filter includes old categories, and counts ignore the filter", async () => {
  await db.insert(climbPost).values([
    climb("reseña", 1),
    climb("sugerencia-vieja", 2, "suggestion"),
    climb("pregunta", 3, "question"),
    climb("incidente", 4, "incident", "medium"),
  ])

  const reviews = await getAdminPostsPage({ tab: "muro", category: "review" }, deps())
  assert.deepEqual(reviews.rows.map((p) => p.id), ["reseña", "sugerencia-vieja"])
  assert.equal(reviews.total, 2)
  assert.deepEqual(reviews.categoryCounts, { review: 2, question: 1, incident: 1 })

  const questions = await getAdminPostsPage({ tab: "muro", category: "question" }, deps())
  assert.deepEqual(questions.rows.map((p) => p.id), ["pregunta"])
})

test("a page brings 50 posts, a page past the end brings the last one, and only their replies", async () => {
  await db.insert(climbPost).values(Array.from({ length: 55 }, (_, i) => climb(`p${i}`, i)))
  await db.insert(postReply).values([
    { id: "r-primera", postType: "muro", postId: "p0", authorName: "A", comment: "Hola", contactInfo: "a@prueba.test" },
    { id: "r-ultima", postType: "muro", postId: "p54", authorName: "B", comment: "Hola", contactInfo: "b@prueba.test" },
    { id: "r-otro-tipo", postType: "camping", postId: "p54", authorName: "C", comment: "Hola", contactInfo: "c@prueba.test" },
  ])

  const first = await getAdminPostsPage({ tab: "muro", page: 1 }, deps())
  assert.equal(first.rows.length, 50)
  assert.equal(first.rows[0]?.id, "p0")
  assert.deepEqual(first.replies.map((r) => r.id), ["r-primera"])

  const past = await getAdminPostsPage({ tab: "muro", page: 7 }, deps())
  assert.equal(past.page, 2)
  assert.deepEqual(past.rows.map((p) => p.id), ["p50", "p51", "p52", "p53", "p54"])
  assert.deepEqual(past.replies.map((r) => r.id), ["r-ultima"])
})

test("tab counts include incidents, and equipment posts have no category filter", async () => {
  await db.insert(climbPost).values([climb("a", 1), climb("b", 2, "incident", "high")])
  await db.insert(campingPost).values({
    id: "c", authorName: "C", visitDate: "2026-12-01", comment: "Comentario", contactInfo: "c@prueba.test",
    rating: 0, category: "incident", urgencyLevel: "low",
  })
  await db.insert(equipmentPost).values({
    id: "e", authorName: "E", comment: "Comentario", contactInfo: "e@prueba.test", rating: 4,
  })

  assert.deepEqual(await getAdminPostTabCounts(deps()), {
    muro: { total: 2, incidents: 1 },
    camping: { total: 1, incidents: 1 },
    boulder: { total: 0, incidents: 0 },
    equipos: { total: 1, incidents: 0 },
  })

  const equipment = await getAdminPostsPage({ tab: "equipos", category: "incident" }, deps())
  assert.equal(equipment.category, "all")
  assert.deepEqual(equipment.rows.map((p) => p.id), ["e"])
})

test("chatbot sessions: most recent activity first, with their message count", async () => {
  await db.insert(chatSession).values([
    { id: "vieja", updatedAt: minutesAgo(60) },
    { id: "reciente", updatedAt: minutesAgo(1) },
  ])
  await db.insert(chatMessage).values([
    { id: "m1", sessionId: "vieja", userMessage: "Hola", botResponse: "Hola" },
    { id: "m2", sessionId: "vieja", userMessage: "Precio", botResponse: "Depende" },
  ])

  const page = await getChatSessionsPage(1, deps())
  assert.deepEqual(
    page.rows.map((s) => [s.id, s.messageCount]),
    [["reciente", 0], ["vieja", 2]],
  )
  assert.equal(page.total, 2)
})
