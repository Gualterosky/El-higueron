import { count, desc, inArray } from "drizzle-orm"
import { db as appDb } from "@/lib/db"
import { chatMessage, chatSession, type ChatSession } from "@/lib/db/schema"
import { loadPage, type Page } from "@/lib/pagination"

export type ChatSessionWithCount = ChatSession & { messageCount: number }

type Deps = { db: Pick<typeof appDb, "select"> }

/**
 * One page of chatbot sessions, most recent activity first (`chat_session_updated_at_idx`).
 * Messages are counted only for the sessions of the page.
 */
export async function getChatSessionsPage(
  page: number,
  { db }: Deps = { db: appDb },
): Promise<Page<ChatSessionWithCount>> {
  return loadPage(
    page,
    async () => (await db.select({ total: count() }).from(chatSession))[0]?.total ?? 0,
    async (limit, offset) => {
      const sessions = await db
        .select()
        .from(chatSession)
        .orderBy(desc(chatSession.updatedAt), desc(chatSession.id))
        .limit(limit)
        .offset(offset)
      if (sessions.length === 0) return []
      const counts = await db
        .select({ sessionId: chatMessage.sessionId, total: count(chatMessage.id) })
        .from(chatMessage)
        .where(inArray(chatMessage.sessionId, sessions.map((s) => s.id)))
        .groupBy(chatMessage.sessionId)
      const countMap = new Map(counts.map((c) => [c.sessionId, c.total]))
      return sessions.map((s) => ({ ...s, messageCount: countMap.get(s.id) ?? 0 }))
    },
  )
}
