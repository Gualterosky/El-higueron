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
        "camping_equipment_needs",
        "camping_equipment_stock",
        "cancel_camping_by_visitor",
        "change_camping_reservation",
        "claim_camping_nights",
        "delete_closed_account",
        "delete_post_replies",
        "expire_camping_reservation",
        "rent_equipment_combo",
        "set_camping_capacity",
      ],
    )
  } finally {
    await close()
  }
})

test("page switches: drafts start hidden, the rest visible, and each one changes alone", async () => {
  const { client, close } = await createTestDb()
  try {
    await client.query("insert into site_settings (id) values ('default')")
    const read = async () =>
      (
        await client.query<Record<string, boolean | string>>(
          `select hide_historia, hide_talleres, hide_evento, hide_el_lugar, hide_tarifas, hide_logo,
                  hide_formulario, weekday_open, weekday_close, weekend_open, weekend_close
           from site_settings where id = 'default'`,
        )
      ).rows[0]

    assert.deepEqual(await read(), {
      hide_historia: true,
      hide_talleres: true,
      hide_evento: true,
      hide_el_lugar: false,
      hide_tarifas: false,
      hide_logo: false,
      hide_formulario: false,
      weekday_open: "07:00",
      weekday_close: "17:00",
      weekend_open: "07:00",
      weekend_close: "18:00",
    })

    // What the panel switch does: show Historia for a review, then hide it again.
    await client.query("update site_settings set hide_historia = false where id = 'default'")
    const shown = await read()
    assert.equal(shown.hide_historia, false)
    assert.equal(shown.hide_talleres, true)
    assert.equal(shown.hide_evento, true)
    await client.query("update site_settings set hide_historia = true where id = 'default'")
    assert.equal((await read()).hide_historia, true)
  } finally {
    await close()
  }
})

test("parking prices (0036): start with the owner's values and can be edited", async () => {
  const { client, close } = await createTestDb()
  try {
    await client.query("insert into site_settings (id) values ('default')")
    const read = async () =>
      (
        await client.query<{ parking_car_price: number; parking_motorcycle_price: number }>(
          "select parking_car_price, parking_motorcycle_price from site_settings where id = 'default'",
        )
      ).rows[0]

    assert.deepEqual(await read(), { parking_car_price: 5000, parking_motorcycle_price: 2000 })
    await client.query("update site_settings set parking_car_price = 6000 where id = 'default'")
    assert.deepEqual(await read(), { parking_car_price: 6000, parking_motorcycle_price: 2000 })
  } finally {
    await close()
  }
})
