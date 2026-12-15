import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto"
import { gunzipSync, gzipSync } from "node:zlib"

/**
 * Backup and restore of the whole database. Pure: it receives how to run queries,
 * so it works with Neon (scripts/db-backup.ts) and with the database of the tests.
 * The file is always encrypted: it has emails, phones and password hashes.
 */

export type Row = Record<string, unknown>
export type Query = { text: string; values?: unknown[] }
/** Runs all the queries as one transaction: all of them, or none. */
export type RunTransaction = (queries: Query[], options: { readOnly: boolean }) => Promise<Row[][]>

export type Backup = {
  version: 1
  createdAt: string
  /** Last migration applied when the copy was made. */
  migration: string
  tables: Record<string, Row[]>
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`

const TABLES_QUERY = `select c.relname as name from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' order by 1`

const MIGRATION_QUERY = `select max(created_at)::text as migration from drizzle.__drizzle_migrations`

const FOREIGN_KEYS_QUERY = `select conrelid::regclass::text as child, confrelid::regclass::text as parent
  from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace`

/** Not copied: rate_limit rows expire in hours, and playing_with_neon is Neon's sample
 *  table, not part of the project (no migration creates it, so it cannot be restored). */
const SKIPPED = new Set(["rate_limit", "playing_with_neon"])

export async function createBackup(run: RunTransaction): Promise<Backup> {
  const [found] = await run([{ text: TABLES_QUERY }], { readOnly: true })
  const names = found.map((row) => String(row.name)).filter((name) => !SKIPPED.has(name))
  // One transaction: every table is copied at the same instant.
  const [migrationRows, ...tables] = await run(
    [
      { text: MIGRATION_QUERY },
      ...names.map((name) => ({
        text: `select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)::text as rows from ${quote(name)} t`,
      })),
    ],
    { readOnly: true },
  )
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    migration: String(migrationRows[0]?.migration ?? ""),
    tables: Object.fromEntries(names.map((name, i) => [name, JSON.parse(String(tables[i][0].rows)) as Row[]])),
  }
}

/** Parents first, so a row never points to another one that is not there yet. */
export function sortByDependency(names: string[], links: { child: string; parent: string }[]): string[] {
  const sorted: string[] = []
  const pending = new Set(names)
  while (pending.size > 0) {
    const ready = [...pending].filter((name) =>
      links.every((link) => link.child !== name || link.parent === name || !pending.has(link.parent)),
    )
    if (ready.length === 0) throw new Error(`Tables that depend on each other: ${[...pending].join(", ")}`)
    for (const name of ready) {
      sorted.push(name)
      pending.delete(name)
    }
  }
  return sorted
}

const BATCH = 200

/** A copy made before 0054 can carry a consent twice, which the unique index rejects: it is
 *  restored as that migration left the database, with the first of each. */
export function asCurrentSchema(tables: Backup["tables"]): Backup["tables"] {
  if (!tables.privacy_consent) return tables
  const first = new Map<string, Row>()
  const age = (row: Row) => `${row.accepted_at}|${row.id}`
  for (const row of tables.privacy_consent) {
    const key = JSON.stringify([row.subject_type, row.subject_id, row.purpose, row.policy_version])
    const kept = first.get(key)
    if (!kept || age(row) < age(kept)) first.set(key, row)
  }
  return { ...tables, privacy_consent: [...first.values()] }
}

/**
 * Puts a copy into an EMPTY database that already has the migrations. It stops if
 * there is any row, so it can never overwrite data.
 */
export async function restoreBackup(backup: Backup, run: RunTransaction): Promise<Record<string, number>> {
  if (backup.version !== 1) throw new Error("This backup was made with another version of the script.")
  const [found, keys, migrationRows] = await run(
    [{ text: TABLES_QUERY }, { text: FOREIGN_KEYS_QUERY }, { text: MIGRATION_QUERY }],
    { readOnly: true },
  )
  const existing = new Set(found.map((row) => String(row.name)))
  const missing = Object.keys(backup.tables).filter((name) => !existing.has(name))
  if (missing.length > 0) throw new Error(`The target database has no tables: ${missing.join(", ")}`)
  // An older database could lack columns, and their data would be lost in silence.
  if (Number(migrationRows[0]?.migration ?? 0) < Number(backup.migration)) {
    throw new Error("The target database has older migrations than the copy. Apply them first.")
  }

  const counts = await run(
    [...existing].map((name) => ({ text: `select count(*)::int as n from ${quote(name)}` })),
    { readOnly: true },
  )
  const used = [...existing].filter((_, i) => Number(counts[i][0].n) > 0)
  if (used.length > 0) throw new Error(`The target database is not empty: ${used.join(", ")}`)

  const tables = asCurrentSchema(backup.tables)
  const links = keys.map((row) => ({
    child: String(row.child).replace(/"/g, ""),
    parent: String(row.parent).replace(/"/g, ""),
  }))
  const inserts: Query[] = []
  for (const name of sortByDependency(Object.keys(tables), links)) {
    const rows = tables[name]
    if (rows.length === 0) continue
    // Only the columns the copy has: a column added by a later migration takes its
    // default (with `select *` it got null and a NOT NULL column made it fail). A
    // column the database no longer has stops the restore instead of being lost.
    const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))].map(quote).join(", ")
    for (let start = 0; start < rows.length; start += BATCH) {
      inserts.push({
        text: `insert into ${quote(name)} (${columns}) select ${columns} from jsonb_populate_recordset(null::${quote(name)}, $1::jsonb)`,
        values: [JSON.stringify(rows.slice(start, start + BATCH))],
      })
    }
  }
  if (inserts.length > 0) await run(inserts, { readOnly: false })
  return Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length]))
}

// ── Comparing ────────────────────────────────────────────────────────────────

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, item]) => [key, canonical(item)]),
  )
}

/** Same data, same value, in any order. */
export function checksum(tables: Backup["tables"]): string {
  const hash = createHash("sha256")
  for (const name of Object.keys(tables).sort()) {
    hash.update(name)
    for (const line of tables[name].map((row) => JSON.stringify(canonical(row))).sort()) hash.update(line)
  }
  return hash.digest("hex")
}

// ── Encrypted file ───────────────────────────────────────────────────────────

const MAGIC = Buffer.from("HIGUERON1")
export const MIN_PASSPHRASE = 16

const deriveKey = (passphrase: string, salt: Buffer) => scryptSync(passphrase, salt, 32, { N: 2 ** 15, maxmem: 64 * 1024 * 1024 })

function checkPassphrase(passphrase: string): void {
  if (passphrase.length < MIN_PASSPHRASE) {
    throw new Error(`BACKUP_PASSPHRASE needs ${MIN_PASSPHRASE} characters or more.`)
  }
}

export function encryptBackup(backup: Backup, passphrase: string): Buffer {
  checkPassphrase(passphrase)
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", deriveKey(passphrase, salt), iv)
  const body = Buffer.concat([cipher.update(gzipSync(JSON.stringify(backup))), cipher.final()])
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body])
}

export function decryptBackup(file: Buffer, passphrase: string): Backup {
  checkPassphrase(passphrase)
  if (!file.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("This is not a backup of this project.")
  let at = MAGIC.length
  const take = (size: number) => file.subarray(at, (at += size))
  const salt = take(16)
  const iv = take(12)
  const tag = take(16)
  const decipher = createDecipheriv("aes-256-gcm", deriveKey(passphrase, Buffer.from(salt)), iv)
  decipher.setAuthTag(tag)
  try {
    const body = Buffer.concat([decipher.update(file.subarray(at)), decipher.final()])
    const backup = JSON.parse(gunzipSync(body).toString("utf8")) as Backup
    // Copies made before a table joined SKIPPED still carry it.
    for (const name of SKIPPED) delete backup.tables[name]
    return backup
  } catch {
    throw new Error("The passphrase is wrong or the file is damaged.")
  }
}
