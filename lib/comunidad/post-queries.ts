import { asc, desc, getTableColumns, ne } from "drizzle-orm"
import { db } from "@/lib/db"
import { communityPost } from "@/lib/db/schema"

/** The contact is kept on purpose: people publish a plan so others can write to them
 *  (with their consent). CommunityFeedSection removes it when the plan ends. */
const { contactId: _contactId, ...publicCommunityColumns } = getTableColumns(communityPost)

/** Approved community posts for the public feed, soonest plan first. The feed
 *  component re-sorts open plans ahead of expired/cancelled ones on top of
 *  this base ordering (see components/comunidad/community-feed.tsx). */
export async function getApprovedCommunityPosts() {
  return db
    .select(publicCommunityColumns)
    .from(communityPost)
    .where(ne(communityPost.status, "hidden"))
    .orderBy(asc(communityPost.eventDate))
}

export async function getAllCommunityPosts() {
  return db.select().from(communityPost).orderBy(desc(communityPost.createdAt))
}
