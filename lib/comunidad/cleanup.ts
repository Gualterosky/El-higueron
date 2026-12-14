import { and, lt, ne } from "drizzle-orm"
import { communityPost } from "@/lib/db/schema"
import { toBogotaDate } from "@/lib/date"
import type { db as appDb } from "@/lib/db"

type Db = Pick<typeof appDb, "update">

/** Days after the date of a plan during which its contact is still kept. */
export const CONTACT_KEPT_DAYS = 30

/** Blanks the contact published in plans whose date passed more than CONTACT_KEPT_DAYS ago,
 *  cancelled or not. The contact's own record in the panel does not change.
 *  Returns how many posts were blanked. */
export async function deleteOldPlanContacts({ db }: { db: Db }, now = new Date()): Promise<number> {
  const oldestKept = toBogotaDate(new Date(now.getTime() - CONTACT_KEPT_DAYS * 24 * 60 * 60 * 1000))
  const rows = await db
    .update(communityPost)
    .set({ contactInfo: "" })
    .where(and(lt(communityPost.eventDate, oldestKept), ne(communityPost.contactInfo, "")))
    .returning({ id: communityPost.id })
  return rows.length
}
