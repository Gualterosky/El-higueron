import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, test } from "node:test"
import { eq } from "drizzle-orm"
import { user, userPreference } from "@/lib/db/schema"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** The language of an account (system_architecture.md 38): one row per account, gone with it. */

let db: TestDb
let close: () => Promise<void>

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

test("the language of an account is saved once, changed in place and deleted with the account", async () => {
  await db.insert(user).values({ id: "u1", name: "Ana", email: "ana@example.com" })
  const save = (locale: string) =>
    db
      .insert(userPreference)
      .values({ userId: "u1", locale })
      .onConflictDoUpdate({ target: userPreference.userId, set: { locale } })

  await save("en")
  await save("es")
  const rows = await db.select().from(userPreference).where(eq(userPreference.userId, "u1"))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].locale, "es")

  await db.delete(user).where(eq(user.id, "u1"))
  assert.equal((await db.select().from(userPreference)).length, 0)
})
