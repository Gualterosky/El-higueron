import "server-only"
import { desc, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { contact, user } from "@/lib/db/schema"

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

export async function getContactsForAdmin(): Promise<AdminContact[]> {
  return db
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
    .orderBy(desc(contact.lastSeenAt))
}
