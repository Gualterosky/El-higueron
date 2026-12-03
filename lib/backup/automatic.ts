import { checksum, createBackup, decryptBackup, encryptBackup, type RunTransaction } from "./backup"
import { backupKey, missingBackupEnv, r2BackupStore, type BackupStore, type StoredBackup } from "./storage"

/** Weekly copy of the database, called by /api/cron/db-backup. */

export const KEEP_DAYS = 35
/** Never deleted, however old: without this, a stopped cron could end with no copies. */
export const KEEP_AT_LEAST = 5
/** A copy a week, plus a day for a late run. */
export const LATE_AFTER_HOURS = 8 * 24

const DAY_MS = 24 * 60 * 60 * 1000

/** Copies that can be deleted now. */
export function oldBackups(stored: StoredBackup[], now = new Date()): StoredBackup[] {
  const limit = now.getTime() - KEEP_DAYS * DAY_MS
  return [...stored]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(KEEP_AT_LEAST)
    .filter((item) => item.createdAt.getTime() < limit)
}

export async function runAutomaticBackup(input: {
  run: RunTransaction
  store: BackupStore
  passphrase: string
  now?: Date
}): Promise<{ key: string; rows: number; deleted: number }> {
  const { run, store, passphrase, now = new Date() } = input
  const backup = await createBackup(run)
  const file = encryptBackup(backup, passphrase)
  const key = backupKey(backup.createdAt)
  await store.save(key, file)
  // Read it back from where it was stored before deleting any older one.
  if (checksum(decryptBackup(await store.read(key), passphrase).tables) !== checksum(backup.tables)) {
    throw new Error("The stored copy is different from the database. No old copy was deleted.")
  }

  const old = oldBackups(await store.list(), now)
  for (const item of old) await store.remove(item.key)
  const rows = Object.values(backup.tables).reduce((sum, list) => sum + list.length, 0)
  return { key, rows, deleted: old.length }
}

export type BackupStatus =
  | { state: "not_configured" }
  | { state: "unavailable" }
  | { state: "none" }
  | { state: "ok" | "late"; lastAt: Date; total: number }

export function describeBackups(stored: StoredBackup[], now = new Date()): BackupStatus {
  if (stored.length === 0) return { state: "none" }
  const last = Math.max(...stored.map((item) => item.createdAt.getTime()))
  const late = now.getTime() - last > LATE_AFTER_HOURS * 60 * 60 * 1000
  return { state: late ? "late" : "ok", lastAt: new Date(last), total: stored.length }
}

/** For the panel: a cron that stops running leaves no error, only an old date. */
export async function getBackupStatus(): Promise<BackupStatus> {
  if (missingBackupEnv().length > 0) return { state: "not_configured" }
  try {
    return describeBackups(await r2BackupStore().list())
  } catch (error) {
    console.error("[backup] the copies could not be listed:", error)
    return { state: "unavailable" }
  }
}
