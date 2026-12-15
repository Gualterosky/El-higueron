import assert from "node:assert/strict"
import { after, before, test } from "node:test"
import type { PGlite } from "@electric-sql/pglite"
import {
  checksum,
  createBackup,
  decryptBackup,
  encryptBackup,
  restoreBackup,
  sortByDependency,
  type Backup,
} from "@/lib/backup/backup"
import { checkRestore, createMemoryDatabase, memoryTransaction } from "@/lib/backup/check"

const PASSPHRASE = "una frase larga de prueba"
let source: PGlite
let backup: Backup

before(async () => {
  source = await createMemoryDatabase()
  await source.exec(`
    insert into "user" (id, name, email) values ('u1', 'Ana "Ñandú" 🧗', 'ana@prueba.test');
    insert into account (id, account_id, provider_id, user_id, password) values ('a1', 'u1', 'credential', 'u1', 'hash');
    insert into contact (id, email, user_id) values ('c1', 'ana@prueba.test', 'u1');
    insert into reservation (id, type, name, contact_info, contact_id, number_of_people, arrival_date, notes)
      values ('r1', 'camping', 'Ana', 'x', 'c1', 2, '2027-01-01', E'línea 1\\nlínea 2');
    insert into climb_post (id, author_name, ascent_date, route_id, route_ids, comment, contact_info, rating, created_at)
      values ('p1', 'Ana', '2026-12-01', 'MBS01', array['MBS01','a,"b"'], 'hola', 'x', 5, '2026-12-01 10:11:12.345678');
    insert into rate_limit (key, hits, reset_at) values ('k', 1, now());
  `)
  backup = await createBackup(memoryTransaction(source))
})
after(() => source.close())

test("copies every table except the temporary counters", () => {
  assert.equal(backup.tables.reservation.length, 1)
  assert.equal(backup.tables.rate_limit, undefined)
  assert.ok(Object.keys(backup.tables).length >= 27)
})

test("a copy can be restored and every row is identical", async () => {
  await checkRestore(backup)
})

test("the check notices a change in a single value", async () => {
  const target = await createMemoryDatabase()
  const run = memoryTransaction(target)
  await restoreBackup(backup, run)
  await target.exec(`update climb_post set comment = 'otro'`)
  const { tables } = await createBackup(run)
  assert.notEqual(checksum(tables), checksum(backup.tables))
  await target.close()
})

test("it refuses to write into a database that has data", async () => {
  await assert.rejects(restoreBackup(backup, memoryTransaction(source)), /not empty/)
})

test("if one row fails, nothing is written", async () => {
  const target = await createMemoryDatabase()
  const broken: Backup = {
    ...backup,
    tables: { ...backup.tables, reservation: [{ ...backup.tables.reservation[0], contact_id: "no-existe" }] },
  }
  await assert.rejects(restoreBackup(broken, memoryTransaction(target)))
  const { rows } = await target.query<{ n: number }>(`select count(*)::int n from "user"`)
  assert.equal(rows[0].n, 0)
  await target.close()
})

test("it refuses a database with older migrations", async () => {
  const target = await createMemoryDatabase()
  const newer = { ...backup, migration: String(Number(backup.migration) + 1) }
  await assert.rejects(restoreBackup(newer, memoryTransaction(target)), /older migrations/)
  await target.close()
})

test("a copy made before a migration that adds NOT NULL columns restores with their defaults", async () => {
  // Like a copy of Neon taken before 0036: site_settings without the parking prices.
  const site = await createMemoryDatabase()
  await site.exec(`insert into site_settings (id, climbing_price) values ('default', 9000)`)
  const full = await createBackup(memoryTransaction(site))
  await site.close()
  const older: Backup = {
    ...full,
    tables: {
      ...full.tables,
      site_settings: full.tables.site_settings.map(({ parking_car_price, parking_motorcycle_price, ...row }) => {
        void parking_car_price
        void parking_motorcycle_price
        return row
      }),
    },
  }
  await checkRestore(older)

  const target = await createMemoryDatabase()
  await restoreBackup(older, memoryTransaction(target))
  const { rows } = await target.query<{ climbing_price: number; parking_car_price: number }>(
    `select climbing_price, parking_car_price from site_settings`,
  )
  assert.deepEqual(rows, [{ climbing_price: 9000, parking_car_price: 5000 }])
  await target.close()
})

test("a copy with a column the database no longer has is refused, not lost in silence", async () => {
  const target = await createMemoryDatabase()
  const extra: Backup = {
    ...backup,
    tables: { ...backup.tables, contact: [{ ...backup.tables.contact[0], columna_borrada: "x" }] },
  }
  await assert.rejects(restoreBackup(extra, memoryTransaction(target)), /columna_borrada/)
  await target.close()
})

test("the file is encrypted and cannot be changed", () => {
  const file = encryptBackup(backup, PASSPHRASE)
  assert.ok(!file.includes("ana@prueba.test"))
  assert.equal(checksum(decryptBackup(file, PASSPHRASE).tables), checksum(backup.tables))
  assert.throws(() => decryptBackup(file, "otra frase larga distinta"), /wrong or the file is damaged/)
  const changed = Buffer.from(file)
  changed[changed.length - 1] ^= 1
  assert.throws(() => decryptBackup(changed, PASSPHRASE), /wrong or the file is damaged/)
  assert.throws(() => decryptBackup(Buffer.from("hola"), PASSPHRASE), /not a backup/)
  assert.throws(() => encryptBackup(backup, "corta"), /characters or more/)
})

test("a copy that carries Neon's sample table can still be restored", async () => {
  const withSample: Backup = { ...backup, tables: { ...backup.tables, playing_with_neon: [{ id: 1, name: "x" }] } }
  const opened = decryptBackup(encryptBackup(withSample, PASSPHRASE), PASSPHRASE)
  assert.equal(opened.tables.playing_with_neon, undefined)
  await checkRestore(opened)
})

test("a copy with a consent recorded twice restores with the first one", async () => {
  const consent = (id: string, accepted_at: string) =>
    ({ id, subject_type: "chat", subject_id: "s1", purpose: "data_processing", policy_version: "v1", accepted_at })
  const older: Backup = {
    ...backup,
    tables: { ...backup.tables, privacy_consent: [consent("b", "2026-12-02T10:00:00"), consent("a", "2026-12-01T10:00:00")] },
  }
  await checkRestore(older)

  const target = await createMemoryDatabase()
  await restoreBackup(older, memoryTransaction(target))
  const { rows } = await target.query<{ id: string }>("select id from privacy_consent")
  assert.deepEqual(rows, [{ id: "a" }])
  await target.close()
})

test("parents go before their children", () => {
  assert.deepEqual(sortByDependency(["hijo", "padre", "solo"], [{ child: "hijo", parent: "padre" }]), ["padre", "solo", "hijo"])
  assert.throws(
    () => sortByDependency(["a", "b"], [{ child: "a", parent: "b" }, { child: "b", parent: "a" }]),
    /depend on each other/,
  )
})
