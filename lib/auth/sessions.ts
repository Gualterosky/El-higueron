import { and, desc, eq, gt, ne } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { session } from "@/lib/db/schema"

/**
 * Devices where an account is open. No permissions are checked here: the Server
 * Actions in security-actions.ts do it. Not a Server Action on purpose.
 */

type Deps = { db: Pick<typeof appDb, "select" | "delete"> }

/** Never includes the token nor the IP: only what the person needs to recognize it. */
export type OpenSession = {
  id: string
  browser: string | null
  system: string | null
  startedAt: Date
  isCurrent: boolean
}

const BROWSERS: [RegExp, string][] = [
  // The order matters: Edge, Opera and Samsung also say "Chrome"; Chrome also says "Safari".
  [/\bEdg(?:e|A|iOS)?\//, "Edge"],
  [/\bOPR\/|\bOpera/, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//, "Firefox"],
  [/\bChrome\/|\bCriOS\//, "Chrome"],
  [/\bSafari\//, "Safari"],
]

const SYSTEMS: [RegExp, string][] = [
  [/\biPhone\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bAndroid\b/, "Android"],
  [/\bWindows\b/, "Windows"],
  [/\bMacintosh\b|\bMac OS X\b/, "Mac"],
  [/\bLinux\b/, "Linux"],
]

const firstMatch = (list: [RegExp, string][], text: string) =>
  list.find(([pattern]) => pattern.test(text))?.[1] ?? null

export function describeDevice(userAgent: string | null) {
  const text = userAgent ?? ""
  return { browser: firstMatch(BROWSERS, text), system: firstMatch(SYSTEMS, text) }
}

export async function listOpenSessions(
  { db }: Deps,
  input: { userId: string; currentId: string },
  now = new Date(),
): Promise<OpenSession[]> {
  const rows = await db
    .select({ id: session.id, userAgent: session.userAgent, startedAt: session.createdAt })
    .from(session)
    .where(and(eq(session.userId, input.userId), gt(session.expiresAt, now)))
    .orderBy(desc(session.createdAt))
    .limit(50)
  return rows
    .map(({ userAgent, ...row }) => ({
      ...row,
      ...describeDevice(userAgent),
      isCurrent: row.id === input.currentId,
    }))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent))
}

/** Closes one session, or every other one when there is no `id`. Never the current one. */
export async function closeSessions(
  { db }: Deps,
  input: { userId: string; currentId: string; id?: string },
): Promise<void> {
  await db
    .delete(session)
    .where(
      and(
        eq(session.userId, input.userId),
        ne(session.id, input.currentId),
        input.id === undefined ? undefined : eq(session.id, input.id),
      ),
    )
}
