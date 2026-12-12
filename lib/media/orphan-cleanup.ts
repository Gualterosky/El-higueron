import type { db as appDb } from "@/lib/db"
import { boulderPost, campingPost, climbPost } from "@/lib/db/schema"
import {
  destroyPublicId,
  getCloudinaryConfig,
  parseCloudinaryUrl,
  type Config,
} from "@/lib/media/cloudinary-delete"
import { unpublishedTag } from "@/lib/media/upload-signature"

/**
 * Photos and videos that someone uploaded and never attached to a post (the form was closed,
 * the post failed) stay in Cloudinary for ever. Every signed upload carries the tag of its day
 * (`sin-publicar-AAAA-MM-DD`, lib/media/upload-signature.ts); once a day the cron lists the tags
 * of 2 to 9 days ago and removes the files that no post uses. Two days is far more than the time
 * to fill a form; nine days bounds how much Cloudinary is read. Never throws.
 *
 * It needs the Admin API of Cloudinary (the same key and secret as the other deletions).
 */

type Db = Pick<typeof appDb, "select">
type Fetch = typeof fetch
type Resource = { public_id: string; resource_type?: string }

const FIRST_DAY_BACK = 2
const LAST_DAY_BACK = 9
/** A mistake here must not empty the account: few deletions per run. */
export const MAX_ORPHAN_DELETIONS = 50
const DAY = 24 * 60 * 60 * 1000

/** Tags of the days that the cleaning looks at. */
export function orphanTagsToCheck(now: Date): string[] {
  const tags: string[] = []
  for (let back = FIRST_DAY_BACK; back <= LAST_DAY_BACK; back += 1) {
    tags.push(unpublishedTag(new Date(now.getTime() - back * DAY)))
  }
  return tags
}

async function listTagged(config: Config, type: "image" | "video", tag: string, fetchImpl: Fetch): Promise<Resource[]> {
  const auth = Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64")
  const response = await fetchImpl(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/resources/${type}/tags/${encodeURIComponent(tag)}?max_results=100`,
    { headers: { authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(10_000) },
  )
  // Nothing was uploaded with that tag (or the type): not an error.
  if (response.status === 404) return []
  if (!response.ok) throw new Error(`Cloudinary answered ${response.status}`)
  const body = (await response.json()) as { resources?: Resource[] }
  return body.resources ?? []
}

/** The ids (`type:publicId`) of every file that a post uses. */
async function usedFiles(db: Db, cloudName: string): Promise<Set<string>> {
  const used = new Set<string>()
  for (const table of [climbPost, campingPost, boulderPost]) {
    const rows = await db.select({ urls: table.mediaUrls }).from(table)
    for (const { urls } of rows) {
      for (const url of urls ?? []) {
        const file = parseCloudinaryUrl(url, cloudName)
        if (file) used.add(`${file.type}:${file.publicId}`)
      }
    }
  }
  return used
}

/** Returns how many files it removed. */
export async function deleteOrphanMedia(
  { db }: { db: Db },
  {
    config = getCloudinaryConfig(),
    now = new Date(),
    fetchImpl = fetch,
    limit = MAX_ORPHAN_DELETIONS,
  }: { config?: Config | null; now?: Date; fetchImpl?: Fetch; limit?: number } = {},
): Promise<number> {
  if (!config) return 0
  // Read what posts use first: if the database fails, nothing is deleted.
  const used = await usedFiles(db, config.cloudName)
  let removed = 0
  for (const tag of orphanTagsToCheck(now)) {
    for (const type of ["image", "video"] as const) {
      for (const resource of await listTagged(config, type, tag, fetchImpl)) {
        if (removed >= limit) return removed
        if (used.has(`${type}:${resource.public_id}`)) continue
        if (await destroyPublicId(config, type, resource.public_id, fetchImpl).catch(() => false)) removed += 1
      }
    }
  }
  return removed
}
