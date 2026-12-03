import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { decryptBackup } from "../lib/backup/backup"
import { missingBackupEnv, r2BackupStore } from "../lib/backup/storage"

/**
 * pnpm db:backup:download             → lists the automatic copies
 * pnpm db:backup:download latest      → saves the newest one in backups/
 * pnpm db:backup:download FILE.bak    → saves that one
 *
 * It only reads. To restore the file, use pnpm db:restore.
 */
async function main() {
  const missing = missingBackupEnv()
  if (missing.length > 0) throw new Error(`Missing in .env.local: ${missing.join(", ")}`)
  const store = r2BackupStore()
  const copies = (await store.list()).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  if (copies.length === 0) throw new Error("There are no automatic copies yet.")

  const wanted = process.argv[2]
  if (!wanted) {
    for (const { key, size } of copies) console.log(`${key}  ${Math.ceil(size / 1024)} KB`)
    return
  }
  const copy = wanted === "latest" ? copies[0] : copies.find((item) => item.key === wanted)
  if (!copy) throw new Error("That copy does not exist. Run the command without a name to see them.")

  const file = await store.read(copy.key)
  // A copy that cannot be opened is useless: better to find out now.
  decryptBackup(file, process.env.BACKUP_PASSPHRASE ?? "")
  const folder = path.resolve(process.cwd(), "backups")
  mkdirSync(folder, { recursive: true })
  const target = path.join(folder, copy.key)
  writeFileSync(target, file, { mode: 0o600, flag: "wx" })
  console.log(`Saved: ${target}`)
}

main().catch((error: unknown) => {
  console.error("Download failed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
