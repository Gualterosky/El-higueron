import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import { eq, sql } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { climbPost, contact, errorEvent, reservation, user } from "@/lib/db/schema"
import { buildErrorEvent } from "@/lib/monitoring/event"
import {
  claimNotification,
  deleteResolvedErrorEvents,
  listErrorEvents,
  MAX_ERROR_ROWS,
  resolveErrorEvent,
  saveErrorEvent,
} from "@/lib/monitoring/store"
import { createTestDb, type TestDb } from "../helpers/test-db"

let db: TestDb
let client: Awaited<ReturnType<typeof createTestDb>>["client"]
let close: () => Promise<void>
const asApp = () => db as unknown as typeof appDb

before(async () => {
  ;({ db, client, close } = await createTestDb())
})
after(() => close())
beforeEach(async () => {
  await db.delete(errorEvent)
})

const event = (message: string) => buildErrorEvent({ source: "server", scope: "prueba", message })

// ── Row level security ───────────────────────────────────────────────────────

test("every table has row level security", async () => {
  const { rows } = await client.query<{ relname: string }>(`
    select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)
  assert.deepEqual(rows, [])
})

test("another database role reads nothing, even with permission on the table", async () => {
  await db.insert(user).values({ id: "u1", name: "Ana", email: "ana@prueba.test" })
  await client.exec(`create role visitante_bd; grant usage on schema public to visitante_bd;
    grant select, insert, update, delete on all tables in schema public to visitante_bd; set role visitante_bd;`)
  try {
    assert.equal((await client.query('select * from "user"')).rows.length, 0)
    await assert.rejects(
      client.query(`insert into "user" (id, name, email) values ('u2', 'x', 'x@x.test')`),
      /row-level security/,
    )
    assert.equal((await client.query(`delete from "user"`)).affectedRows ?? 0, 0)
  } finally {
    await client.exec("reset role")
  }
  // The site connects as the owner: it keeps working.
  assert.equal((await db.select().from(user)).length, 1)
  await db.delete(user)
})

// ── Injection ────────────────────────────────────────────────────────────────

test("text with SQL is stored as plain text", async () => {
  const attack = `'); DROP TABLE "climb_post"; --`
  await db.insert(climbPost).values({
    id: "p1", authorName: attack, ascentDate: "2026-12-01", routeId: attack, routeIds: [attack],
    comment: attack, contactInfo: "x", rating: 5,
  })
  const [row] = await db.select().from(climbPost).where(eq(climbPost.routeId, attack))
  assert.equal(row.comment, attack)
  assert.deepEqual(row.routeIds, [attack])
  const tagged = await db.execute(sql`SELECT count(*)::int AS n FROM climb_post
    WHERE EXISTS (SELECT 1 FROM unnest(${climbPost.routeIds}) AS rid WHERE rid = ${attack})`)
  assert.equal((tagged.rows[0] as { n: number }).n, 1)
  await db.delete(climbPost)
})

// ── Each person sees only their own data ─────────────────────────────────────

test("the account query only reaches the contacts of that person", async () => {
  await db.insert(user).values([
    { id: "a", name: "A", email: "a@prueba.test" },
    { id: "b", name: "B", email: "b@prueba.test" },
  ])
  await db.insert(contact).values([
    { id: "ca", email: "a@prueba.test", userId: "a" },
    { id: "cb", email: "b@prueba.test", userId: "b" },
  ])
  const base = { type: "camping", contactInfo: "x", numberOfPeople: 1, arrivalDate: "2027-01-01" }
  await db.insert(reservation).values([
    { id: "ra", name: "A", contactId: "ca", ...base },
    { id: "rb", name: "B", contactId: "cb", ...base },
    { id: "rn", name: "Nadie", ...base },
  ])
  // Same condition as getMyReservations (lib/cuenta/queries.ts).
  const mine = await db
    .select({ id: reservation.id })
    .from(reservation)
    .innerJoin(contact, eq(reservation.contactId, contact.id))
    .where(eq(contact.userId, "a"))
  assert.deepEqual(mine, [{ id: "ra" }])
  await db.delete(reservation)
  await db.delete(contact)
  await db.delete(user)
})

// ── Error list ───────────────────────────────────────────────────────────────

test("repeats add up in one row", async () => {
  assert.deepEqual(await saveErrorEvent(event("falla 1"), asApp()), { notify: true })
  await saveErrorEvent(event("falla 2"), asApp())
  const rows = await listErrorEvents(asApp())
  assert.equal(rows.length, 1)
  assert.equal(rows[0].hits, 2)
})

test("an error is notified once a day, even if it happens twice at once", async () => {
  const { fingerprint } = event("falla")
  await saveErrorEvent(event("falla"), asApp())
  const claims = await Promise.all([claimNotification(fingerprint, asApp()), claimNotification(fingerprint, asApp())])
  assert.deepEqual(claims.sort(), [false, true])
  assert.deepEqual(await saveErrorEvent(event("falla"), asApp()), { notify: false })
  await db.update(errorEvent).set({ notifiedAt: new Date(Date.now() - 25 * 3600 * 1000) })
  assert.deepEqual(await saveErrorEvent(event("falla"), asApp()), { notify: true })
})

test("a solved error that happens again is opened again", async () => {
  const { fingerprint } = event("falla")
  await saveErrorEvent(event("falla"), asApp())
  assert.equal(await resolveErrorEvent(fingerprint, asApp()), true)
  assert.equal(await resolveErrorEvent(fingerprint, asApp()), false)
  await saveErrorEvent(event("falla"), asApp())
  assert.equal((await listErrorEvents(asApp()))[0].resolvedAt, null)
})

test("only solved errors are deleted by hand, and old ones by themselves", async () => {
  await saveErrorEvent(event("abierta"), asApp())
  await saveErrorEvent(event("resuelta"), asApp())
  await resolveErrorEvent(event("resuelta").fingerprint, asApp())
  await deleteResolvedErrorEvents(asApp())
  assert.equal((await listErrorEvents(asApp())).length, 1)
  await db.update(errorEvent).set({ lastSeenAt: new Date(Date.now() - 31 * 24 * 3600 * 1000) })
  await saveErrorEvent(event("nueva"), asApp())
  assert.deepEqual((await listErrorEvents(asApp())).map((row) => row.message), ["nueva"])
})

test("the list has a maximum size", async () => {
  await client.exec(`insert into error_event (fingerprint, source, scope, message)
    select 'f' || i, 'client', 'x', 'x' from generate_series(1, ${MAX_ERROR_ROWS}) i`)
  assert.deepEqual(await saveErrorEvent(event("otra"), asApp()), { notify: false })
  const { rows } = await client.query<{ n: number }>("select count(*)::int n from error_event")
  assert.equal(rows[0].n, MAX_ERROR_ROWS)
})
