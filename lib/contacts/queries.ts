import "server-only"
import { count, desc, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { contact, user } from "@/lib/db/schema"
import { loadPage, type Page } from "@/lib/pagination"

export type AdminContact = {
  id: string
  name: string | null
  email: string | null
  phone: string | null
  userId: string | null
  userName: string | null
  lastSeenAt: Date | null
  submissionCount: number
}

/** One page of the contact directory, most recently seen first (`contact_last_seen_at_idx`). */
export async function getContactsPage(page: number): Promise<Page<AdminContact>> {
  return loadPage(
    page,
    async () => (await db.select({ total: count() }).from(contact))[0]?.total ?? 0,
    (limit, offset) =>
      db
        .select({
          id: contact.id,
          name: contact.name,
          email: contact.email,
          phone: contact.phone,
          userId: contact.userId,
          userName: user.name,
          lastSeenAt: contact.lastSeenAt,
          submissionCount: contact.submissionCount,
        })
        .from(contact)
        .leftJoin(user, eq(contact.userId, user.id))
        .orderBy(desc(contact.lastSeenAt), desc(contact.id))
        .limit(limit)
        .offset(offset),
  )
}
