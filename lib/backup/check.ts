import path from "node:path"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"
import { asCurrentSchema, checksum, createBackup, restoreBackup, type Backup, type Row, type RunTransaction } from "./backup"

/** Only for scripts and tests: @electric-sql/pglite is a development dependency. */
export function memoryTransaction(client: PGlite): RunTransaction {
  return async (queries, { readOnly }) =>
    client.transaction(async (tx) => {
      if (readOnly) await tx.exec("set transaction isolation level repeatable read read only")
      const results: Row[][] = []
      for (const query of queries) results.push((await tx.query<Row>(query.text, query.values ?? [])).rows)
      return results
    })
}

export async function createMemoryDatabase(): Promise<PGlite> {
  const client = new PGlite()
  await migrate(drizzle(client), { migrationsFolder: path.resolve(process.cwd(), "drizzle") })
  return client
}

/** Restores the copy in a new database in memory and compares every row. */
export async function checkRestore(backup: Backup): Promise<void> {
  const client = await createMemoryDatabase()
  try {
    const run = memoryTransaction(client)
    await restoreBackup(backup, run)
    const { tables } = await createBackup(run)
    // Newer migrations may have added tables or columns (empty or with their default) after the copy.
    const expected = asCurrentSchema(backup.tables)
    const same = Object.fromEntries(
      Object.entries(expected).map(([name, rows]) => {
        const columns = new Set(rows.flatMap((row) => Object.keys(row)))
        return [
          name,
          tables[name].map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => columns.has(key)))),
        ]
      }),
    )
    if (checksum(same) !== checksum(expected)) {
      const different = Object.keys(expected).filter(
        (name) => checksum({ [name]: same[name] }) !== checksum({ [name]: expected[name] }),
      )
      throw new Error(`The restored data is different in: ${different.join(", ")}`)
    }
  } finally {
    await client.close()
  }
}
