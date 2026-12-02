import { count, desc } from "drizzle-orm"
import { db } from "@/lib/db"
import { chatMessage, chatSession } from "@/lib/db/schema"

/** All sessions ordered by most recent activity, with message count. */
export async function getAllChatSessions() {
  const [sessions, counts] = await Promise.all([
    db.select().from(chatSession).orderBy(desc(chatSession.updatedAt)),
    db
      .select({ sessionId: chatMessage.sessionId, total: count(chatMessage.id) })
      .from(chatMessage)
      .groupBy(chatMessage.sessionId),
  ])

  const countMap = new Map(counts.map((c) => [c.sessionId, c.total]))

  return sessions.map((s) => ({
    ...s,
    messageCount: countMap.get(s.id) ?? 0,
  }))
}
