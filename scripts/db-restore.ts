import { readFileSync } from "node:fs"
import { asCurrentSchema, checksum, createBackup, decryptBackup, restoreBackup } from "../lib/backup/backup"
import { neonTransaction } from "../lib/backup/neon"

/**
 * pnpm db:restore backups/FILE.bak            → checks the copy, changes nothing
 * pnpm db:restore backups/FILE.bak --apply    → restores it into RESTORE_DATABASE_URL
 *
 * RESTORE_DATABASE_URL must be a NEW, empty database with the migrations applied.
 * It never writes to DATABASE_URL (the one the site uses).
 */

/** Same Neon database, with or without the pooler and whatever the user. */
function sameDatabase(a: string, b: string): boolean {
  const id = (value: string) => {
    const url = new URL(value)
    return `${url.hostname.replace("-pooler.", ".")}${url.pathname}`
  }
  return id(a) === id(b)
}

async function main() {
  const file = process.argv.slice(2).find((arg) => !arg.startsWith("--"))
  if (!file) throw new Error("Write the file: pnpm db:restore backups/FILE.bak")
  const backup = decryptBackup(readFileSync(file), process.env.BACKUP_PASSPHRASE ?? "")
  console.log(`Copy of ${backup.createdAt}:`)
  for (const [name, rows] of Object.entries(backup.tables)) {
    if (rows.length > 0) console.log(`  ${name}: ${rows.length}`)
  }

  if (!process.argv.includes("--apply")) {
    const { checkRestore } = await import("../lib/backup/check")
    await checkRestore(backup)
    console.log("The copy is complete and can be restored. Add --apply to do it.")
    return
  }

  const target = process.env.RESTORE_DATABASE_URL
  if (!target) throw new Error("Set RESTORE_DATABASE_URL to the new, empty database.")
  if (process.env.DATABASE_URL && sameDatabase(target, process.env.DATABASE_URL)) {
    throw new Error("RESTORE_DATABASE_URL is the database the site uses. Use a new one.")
  }
  const run = neonTransaction(target)
  await restoreBackup(backup, run)
  const restored = await createBackup(run)
  const compared = Object.fromEntries(Object.keys(backup.tables).map((name) => [name, restored.tables[name]]))
  if (restored.migration === backup.migration && checksum(compared) !== checksum(asCurrentSchema(backup.tables))) {
    throw new Error("The restored data is different from the copy. Do not use this database.")
  }
  console.log("Restored. Check it, and then change DATABASE_URL in Vercel.")
}

main().catch((error: unknown) => {
  console.error("Restore failed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
