import { sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { equipmentItem, guide, guideLink, siteAnnouncement } from "@/lib/db/schema"
import { imageFileName, isCleanableKey, keyFromPublicUrl } from "@/lib/storage/panel-images"
import { deleteFromR2, isR2Configured } from "@/lib/storage/r2"

/**
 * True if any row still points to the file. Hidden equipment (`deletedAt`) counts
 * too: its rental history shows the photo.
 */
export async function isImageInUse(key: string): Promise<boolean> {
  const name = sql`${imageFileName(key)}::text`
  const result = await db.execute<{ used: boolean }>(sql`
    SELECT (
      EXISTS (SELECT 1 FROM ${equipmentItem} WHERE strpos(image_url, ${name}) > 0)
      OR EXISTS (SELECT 1 FROM ${guide} WHERE strpos(logo_url, ${name}) > 0)
      OR EXISTS (SELECT 1 FROM ${guideLink} WHERE strpos(url, ${name}) > 0)
      OR EXISTS (
        SELECT 1 FROM ${siteAnnouncement}
        WHERE strpos(image_url, ${name}) > 0 OR strpos(cta_url, ${name}) > 0
      )
    ) AS used
  `)
  // Anything but a clear "no" keeps the file.
  return result.rows[0]?.used !== false
}

/**
 * Deletes an image that was just removed from a row, only if nothing else uses it.
 * Call it after saving. It never throws: a file left behind is harmless and
 * `pnpm media:clean` finds it later.
 *
 * Only runs on the published site: a local or preview copy may share the bucket
 * while using another database, and would not see what the real site uses.
 */
export async function deleteImageIfUnused(url: string | null | undefined): Promise<void> {
  if (process.env.VERCEL_ENV !== "production" || !isR2Configured()) return

  const key = keyFromPublicUrl(url, process.env.R2_PUBLIC_URL)
  if (!key || !isCleanableKey(key)) return

  try {
    if (await isImageInUse(key)) return
    await deleteFromR2(key)
  } catch (error) {
    console.error(`[storage] could not clean up ${key}:`, error)
  }
}
