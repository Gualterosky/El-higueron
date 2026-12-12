import { createHash } from "node:crypto"
import { asc, eq, lt, sql } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { mediaDeletion } from "@/lib/db/schema"

/**
 * Removes from Cloudinary the files of deleted accounts. Needs CLOUDINARY_API_KEY and
 * CLOUDINARY_API_SECRET; without them the files wait in `media_deletion`.
 */

type Db = Pick<typeof appDb, "select" | "update" | "delete">
export type Config = { cloudName: string; apiKey: string; apiSecret: string }

const MAX_ATTEMPTS = 24

export function getCloudinaryConfig(env: NodeJS.ProcessEnv = process.env): Config | null {
  const cloudName = env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
  const apiKey = env.CLOUDINARY_API_KEY?.trim()
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim()
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null
}

/** Null when the file is not in this site's account. */
export function parseCloudinaryUrl(
  value: string,
  cloudName: string,
): { type: "image" | "video"; publicId: string } | null {
  try {
    const url = new URL(value)
    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") return null
    const match = /^\/([^/]+)\/(image|video)\/upload\/(?:.+\/)?v\d+\/(.+)\.[a-z0-9]+$/i.exec(url.pathname)
    if (!match || match[1] !== cloudName) return null
    return { type: match[2] as "image" | "video", publicId: decodeURIComponent(match[3]) }
  } catch {
    return null
  }
}

/** Cloudinary: the parameters in alphabetical order plus the secret. */
export function signDestroy(publicId: string, timestamp: number, apiSecret: string): string {
  return createHash("sha1")
    .update(`invalidate=true&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`)
    .digest("hex")
}

/** Removes one file by its id. "not found" counts as done. */
export async function destroyPublicId(
  config: Config,
  type: "image" | "video",
  publicId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const timestamp = Math.floor(Date.now() / 1000)
  const response = await fetchImpl(`https://api.cloudinary.com/v1_1/${config.cloudName}/${type}/destroy`, {
    method: "POST",
    body: new URLSearchParams({
      public_id: publicId,
      invalidate: "true",
      timestamp: String(timestamp),
      api_key: config.apiKey,
      signature: signDestroy(publicId, timestamp, config.apiSecret),
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) return false
  const { result } = (await response.json()) as { result?: string }
  return result === "ok" || result === "not found"
}

async function destroy(config: Config, url: string): Promise<boolean> {
  const file = parseCloudinaryUrl(url, config.cloudName)
  // Not ours: there is nothing this site can remove.
  if (!file) return true
  return destroyPublicId(config, file.type, file.publicId)
}

/** Called by the hourly cron. Returns how many files are done. */
export async function deletePendingMedia(
  { db }: { db: Db },
  { config = getCloudinaryConfig(), remove = destroy, limit = 10 }: {
    config?: Config | null
    remove?: (config: Config, url: string) => Promise<boolean>
    limit?: number
  } = {},
): Promise<number> {
  if (!config) return 0
  const rows = await db
    .select({ url: mediaDeletion.url })
    .from(mediaDeletion)
    .where(lt(mediaDeletion.attempts, MAX_ATTEMPTS))
    .orderBy(asc(mediaDeletion.attempts), asc(mediaDeletion.createdAt))
    .limit(limit)

  let done = 0
  for (const { url } of rows) {
    const removed = await remove(config, url).catch(() => false)
    if (removed) {
      await db.delete(mediaDeletion).where(eq(mediaDeletion.url, url))
      done += 1
      continue
    }
    const [row] = await db
      .update(mediaDeletion)
      .set({ attempts: sql`${mediaDeletion.attempts} + 1` })
      .where(eq(mediaDeletion.url, url))
      .returning({ attempts: mediaDeletion.attempts })
    if (row?.attempts === MAX_ATTEMPTS) {
      console.error("[media] a file of a deleted account could not be removed from Cloudinary")
    }
  }
  return done
}
