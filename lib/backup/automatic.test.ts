import assert from "node:assert/strict"
import { test } from "node:test"
import { decryptBackup, type Backup } from "@/lib/backup/backup"
import { describeBackups, KEEP_AT_LEAST, KEEP_DAYS, oldBackups, runAutomaticBackup } from "@/lib/backup/automatic"
import { checkRestore, createMemoryDatabase, memoryTransaction } from "@/lib/backup/check"
import {
  assertPrivateBucket, backupKey, backupKeyDate, missingBackupEnv, type BackupStore, type StoredBackup,
} from "@/lib/backup/storage"

const PASSPHRASE = "una frase larga de prueba"
const NOW = new Date("2026-12-03T08:00:00.000Z")
const DAY = 86_400_000
const stored = (daysAgo: number): StoredBackup => {
  const createdAt = new Date(NOW.getTime() - daysAgo * DAY)
  return { key: backupKey(createdAt.toISOString()), createdAt, size: 1 }
}

function memoryStore(keys: string[] = []) {
  const files = new Map<string, Buffer>(keys.map((key) => [key, Buffer.from("x")]))
  const store: BackupStore = {
    list: async () => [...files].map(([key, file]) => ({ key, createdAt: backupKeyDate(key)!, size: file.length })),
    save: async (key, file) => void files.set(key, file),
    read: async (key) => files.get(key)!,
    remove: async (key) => void files.delete(key),
  }
  return { files, store }
}

test("the name of a copy says when it was made, and other files are ignored", () => {
  const key = backupKey("2026-12-03T08:00:00.123Z")
  assert.equal(key, "higueron-2026-12-03T08-00-00-123Z.bak")
  assert.equal(backupKeyDate(key)?.toISOString(), "2026-12-03T08:00:00.123Z")
  for (const other of ["foto.jpg", "higueron-ayer.bak", `${key}.txt`, `otra/${key}`]) {
    assert.equal(backupKeyDate(other), null)
  }
})

test("deletes only very old copies and always keeps the newest ones", () => {
  const daily = Array.from({ length: 50 }, (_, i) => stored(i))
  const old = oldBackups(daily, NOW)
  assert.equal(old.length, 50 - KEEP_DAYS - 1)
  assert.ok(old.every((item) => item.createdAt.getTime() < NOW.getTime() - KEEP_DAYS * DAY))
  // The cron was stopped for a year: nothing is deleted.
  const ancient = Array.from({ length: KEEP_AT_LEAST }, (_, i) => stored(365 + i))
  assert.deepEqual(oldBackups(ancient, NOW), [])
})

test("makes a copy that can be restored and cleans the old ones", async () => {
  const source = await createMemoryDatabase()
  try {
    await source.exec(`insert into "user" (id, name, email) values ('u1', 'Ana', 'ana@prueba.test')`)
    const olds = Array.from({ length: 10 }, (_, i) => stored(40 + i).key)
    const { files, store } = memoryStore(olds)
    const result = await runAutomaticBackup({ run: memoryTransaction(source), store, passphrase: PASSPHRASE, now: NOW })
    assert.equal(result.rows > 0, true)
    assert.equal(result.deleted, 10 + 1 - KEEP_AT_LEAST)
    assert.equal(files.size, KEEP_AT_LEAST)
    const file = files.get(result.key)!
    assert.ok(!file.includes("ana@prueba.test"))
    await checkRestore(decryptBackup(file, PASSPHRASE) as Backup)
  } finally {
    await source.close()
  }
})

test("if what was stored is damaged, it fails and deletes nothing", async () => {
  const source = await createMemoryDatabase()
  try {
    const { files, store } = memoryStore(Array.from({ length: 10 }, (_, i) => stored(40 + i).key))
    const broken = { ...store, read: async (key: string) => files.get(key)!.subarray(0, -5) }
    await assert.rejects(
      runAutomaticBackup({ run: memoryTransaction(source), store: broken, passphrase: PASSPHRASE, now: NOW }),
    )
    assert.equal(files.size, 11)
  } finally {
    await source.close()
  }
})

test("the panel notices when the copies stop", () => {
  assert.deepEqual(describeBackups([], NOW), { state: "none" })
  assert.equal(describeBackups([stored(7), stored(14)], NOW).state, "ok")
  assert.equal(describeBackups([stored(9)], NOW).state, "late")
})

test("needs every variable, and refuses the public bucket", () => {
  assert.equal(missingBackupEnv({} as NodeJS.ProcessEnv).length, 5)
  const env = (bucket: string) => ({ R2_BUCKET_NAME: "fotos", R2_BACKUP_BUCKET_NAME: bucket }) as unknown as NodeJS.ProcessEnv
  assert.throws(() => assertPrivateBucket(env("fotos")), /public bucket/)
  assert.doesNotThrow(() => assertPrivateBucket(env("copias")))
})
