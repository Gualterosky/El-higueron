import assert from "node:assert/strict"
import { test } from "node:test"
import { getTableColumns, is } from "drizzle-orm"
import { getTableConfig, PgTable } from "drizzle-orm/pg-core"
import * as schema from "@/lib/db/schema"
import { createTestDb } from "../helpers/test-db"

test("the migrations build the whole database from zero", async () => {
  const { client, close } = await createTestDb()
  try {
    const { rows } = await client.query<{ table_name: string; column_name: string }>(
      "select table_name, column_name from information_schema.columns where table_schema = 'public'",
    )
    const existing = new Set(rows.map((row) => `${row.table_name}.${row.column_name}`))

    const tables = Object.values(schema).filter((value) => is(value, PgTable))
    assert.ok(tables.length >= 27)
    for (const table of tables) {
      const { name } = getTableConfig(table)
      for (const column of Object.values(getTableColumns(table))) {
        assert.ok(existing.has(`${name}.${column.name}`), `missing column ${name}.${column.name}`)
      }
    }

    const functions = await client.query<{ proname: string }>(
      "select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'",
    )
    assert.deepEqual(
      functions.rows.map((row) => row.proname).sort(),
      [
        "account_has_active_booking",
        "cancel_camping_by_visitor",
        "change_camping_reservation",
        "claim_camping_nights",
        "delete_closed_account",
        "expire_camping_reservation",
        "set_camping_capacity",
      ],
    )
  } finally {
    await close()
  }
})
