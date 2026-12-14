import { desc } from "drizzle-orm"
import { db } from "@/lib/db"
import { communityPost } from "@/lib/db/schema"

export async function getAllCommunityPosts() {
  return db.select().from(communityPost).orderBy(desc(communityPost.createdAt))
}
