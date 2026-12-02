import { desc, getTableColumns, ne } from "drizzle-orm"
import { db } from "@/lib/db"
import { campingPost } from "@/lib/db/schema"

/** Every column except the author's contact: it must never reach a public page. */
const { contactInfo: _contactInfo, contactId: _contactId, ...publicCampingColumns } = getTableColumns(campingPost)

export async function getApprovedCampingPosts() {
  return db
    .select(publicCampingColumns)
    .from(campingPost)
    .where(ne(campingPost.status, "hidden"))
    .orderBy(desc(campingPost.createdAt))
}

export async function getAllCampingPosts() {
  return db.select().from(campingPost).orderBy(desc(campingPost.createdAt))
}
