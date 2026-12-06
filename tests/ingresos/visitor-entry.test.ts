import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, test } from "node:test"
import { eq } from "drizzle-orm"
import { user, visitorEntry } from "@/lib/db/schema"
import { createTestDb, type TestDb } from "../helpers/test-db"

let db: TestDb
let close: () => Promise<void>

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

const base = {
  activity: "camping",
  people: 5,
  climbers: 3,
  entryDate: "2026-12-05",
  entryTime: "09:30",
  departureDate: "2026-12-07",
  nights: 2,
  unitPrice: 16000,
  expectedTotal: 160000,
  amountPaid: 160000,
}

test("a group can't have more climbers than people, nor zero people", async () => {
  await db.insert(visitorEntry).values({ id: "ok", ...base })
  await assert.rejects(db.insert(visitorEntry).values({ id: "x1", ...base, climbers: 6 }))
  await assert.rejects(db.insert(visitorEntry).values({ id: "x2", ...base, people: 0, climbers: 0 }))
  await assert.rejects(db.insert(visitorEntry).values({ id: "x3", ...base, climbers: -1 }))
  await db.delete(visitorEntry)
})

test("deleting the account that registered an entry keeps the entry", async () => {
  await db.insert(user).values({ id: "staff1", name: "Staff", email: "staff@prueba.test" })
  await db.insert(visitorEntry).values({ id: "e1", ...base, registeredByUserId: "staff1" })
  await db.delete(user).where(eq(user.id, "staff1"))
  const [row] = await db.select().from(visitorEntry).where(eq(visitorEntry.id, "e1"))
  assert.equal(row.registeredByUserId, null)
  assert.equal(row.notes, "")
  await db.delete(visitorEntry)
})
