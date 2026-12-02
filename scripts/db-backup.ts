import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { checksum, createBackup, decryptBackup, encryptBackup } from "../lib/backup/backup"
import { neonTransaction } from "../lib/backup/neon"

/**
 * pnpm db:backup          → encrypted copy in backups/ (only reads the database)
 * pnpm db:backup --check  → makes the copy, restores it in a database in memory,
 *                           compares both and writes no file
 */
async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("DATABASE_URL is not set in .env.local.")
  const backup = await createBackup(neonTransaction(url))
  const rows = Object.values(backup.tables).reduce((sum, list) => sum + list.length, 0)
  console.log(`Copied ${Object.keys(backup.tables).length} tables and ${rows} rows.`)

  if (process.argv.includes("--check")) {
    const { checkRestore } = await import("../lib/backup/check")
    await checkRestore(backup)
    console.log("Restored in memory: every table and row is identical. No file was written.")
    return
  }

  const passphrase = process.env.BACKUP_PASSPHRASE ?? ""
  const file = encryptBackup(backup, passphrase)
  // Read it back before trusting it.
  if (checksum(decryptBackup(file, passphrase).tables) !== checksum(backup.tables)) {
    throw new Error("The encrypted copy is different from the database. Nothing was written.")
  }
  const folder = path.resolve(process.cwd(), "backups")
  mkdirSync(folder, { recursive: true })
  const target = path.join(folder, `higueron-${backup.createdAt.replace(/[:.]/g, "-")}.bak`)
  writeFileSync(target, file, { mode: 0o600, flag: "wx" })
  console.log(`Saved: ${target} (${Math.ceil(file.length / 1024)} KB)`)
}

main().catch((error: unknown) => {
  console.error("Backup failed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
