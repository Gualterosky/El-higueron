import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"

/**
 * Private R2 bucket of the automatic copies. It must NOT be the bucket of the images,
 * which is public, and it has its own keys: a leak of the image keys does not reach
 * the copies.
 */

const REQUIRED_ENV = [
  "R2_ACCOUNT_ID",
  "R2_BACKUP_BUCKET_NAME",
  "R2_BACKUP_ACCESS_KEY_ID",
  "R2_BACKUP_SECRET_ACCESS_KEY",
] as const

export type StoredBackup = { key: string; createdAt: Date; size: number }

export type BackupStore = {
  list(): Promise<StoredBackup[]>
  save(key: string, file: Buffer): Promise<void>
  read(key: string): Promise<Buffer>
  remove(key: string): Promise<void>
}

/** Names of the variables that are missing. Empty = ready. */
export function missingBackupEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  return [...REQUIRED_ENV, "BACKUP_PASSPHRASE"].filter((key) => !env[key]?.trim())
}

export function assertPrivateBucket(env: NodeJS.ProcessEnv = process.env): void {
  if (env.R2_BACKUP_BUCKET_NAME?.trim() === env.R2_BUCKET_NAME?.trim()) {
    throw new Error("R2_BACKUP_BUCKET_NAME is the public bucket of the images. Use a private one.")
  }
}

const PREFIX = "higueron-"
const KEY = /^higueron-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.bak$/

/** Same name as the copies made by hand with `pnpm db:backup`. */
export function backupKey(createdAt: string): string {
  return `${PREFIX}${createdAt.replace(/[:.]/g, "-")}.bak`
}

/** null when the file is not one of our copies: then it is never deleted. */
export function backupKeyDate(key: string): Date | null {
  const match = KEY.exec(key)
  if (!match) return null
  const [, day, hours, minutes, seconds, ms] = match
  const date = new Date(`${day}T${hours}:${minutes}:${seconds}.${ms}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

export function r2BackupStore(env: NodeJS.ProcessEnv = process.env): BackupStore {
  assertPrivateBucket(env)
  const value = (key: (typeof REQUIRED_ENV)[number]) => {
    const found = env[key]?.trim()
    if (!found) throw new Error(`${key} is not set.`)
    return found
  }
  const Bucket = value("R2_BACKUP_BUCKET_NAME")
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${value("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: value("R2_BACKUP_ACCESS_KEY_ID"),
      secretAccessKey: value("R2_BACKUP_SECRET_ACCESS_KEY"),
    },
  })

  return {
    async list() {
      const found: StoredBackup[] = []
      let token: string | undefined
      do {
        const page = await client.send(
          new ListObjectsV2Command({ Bucket, Prefix: PREFIX, ContinuationToken: token }),
        )
        for (const { Key, Size } of page.Contents ?? []) {
          const createdAt = Key ? backupKeyDate(Key) : null
          if (Key && createdAt) found.push({ key: Key, createdAt, size: Size ?? 0 })
        }
        token = page.IsTruncated ? page.NextContinuationToken : undefined
      } while (token)
      return found
    },
    async save(Key, Body) {
      await client.send(
        new PutObjectCommand({ Bucket, Key, Body, ContentType: "application/octet-stream" }),
      )
    },
    async read(Key) {
      const { Body } = await client.send(new GetObjectCommand({ Bucket, Key }))
      if (!Body) throw new Error("The copy is empty.")
      return Buffer.from(await Body.transformToByteArray())
    },
    async remove(Key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }))
    },
  }
}
