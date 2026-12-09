import { and, desc, eq, gt, inArray, ne } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { session, sessionLabel } from "@/lib/db/schema"

/**
 * Devices where an account is open. No permissions are checked here: the Server
 * Actions in security-actions.ts do it. Not a Server Action on purpose.
 */

type Deps = { db: Pick<typeof appDb, "select" | "delete" | "insert"> }

/** Never includes the token nor the IP: only what the person needs to recognize it. */
export type OpenSession = {
  id: string
  /** Name the person gave it ("Motorola 24"); the browser and system are shown after it. */
  label: string | null
  browser: string | null
  system: string | null
  startedAt: Date
  isCurrent: boolean
}

/** Longest name for a session; the database checks it too (migration 0049). */
export const MAX_SESSION_LABEL_LENGTH = 40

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

/**
 * Cleans a name typed by the person: no control characters, spaces collapsed.
 * "" means "remove the name". null means it is not valid (not text, or too long).
 */
export function normalizeSessionLabel(value: unknown): string | null {
  if (typeof value !== "string") return null
  // Control and invisible characters (zero-width, text direction, line breaks) become spaces.
  const clean = value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
  return [...clean].length > MAX_SESSION_LABEL_LENGTH ? null : clean
}

/** Names of these sessions. Without the migration 0049 the list still shows, without names. */
async function readLabels({ db }: Deps, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  try {
    const rows = await db
      .select({ sessionId: sessionLabel.sessionId, label: sessionLabel.label })
      .from(sessionLabel)
      .where(inArray(sessionLabel.sessionId, ids))
    return new Map(rows.map((row) => [row.sessionId, row.label]))
  } catch (error) {
    console.error("[auth] the session names could not be read:", error)
    return new Map()
  }
}

export async function listOpenSessions(
  deps: Deps,
  input: { userId: string; currentId: string },
  now = new Date(),
): Promise<OpenSession[]> {
  const rows = await deps.db
    .select({ id: session.id, userAgent: session.userAgent, startedAt: session.createdAt })
    .from(session)
    .where(and(eq(session.userId, input.userId), gt(session.expiresAt, now)))
    .orderBy(desc(session.createdAt))
    .limit(50)
  const labels = await readLabels(deps, rows.map((row) => row.id))
  return rows
    .map(({ userAgent, ...row }) => ({
      ...row,
      label: labels.get(row.id) ?? null,
      ...describeDevice(userAgent),
      isCurrent: row.id === input.currentId,
    }))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent))
}

/**
 * Gives a name to one session of this person, this one included. An empty name removes it.
 * Returns false if the session is not theirs or has already ended.
 */
export async function renameSession(
  { db }: Deps,
  input: { userId: string; id: string; label: string },
  now = new Date(),
): Promise<boolean> {
  const [own] = await db
    .select({ id: session.id })
    .from(session)
    .where(and(eq(session.id, input.id), eq(session.userId, input.userId), gt(session.expiresAt, now)))
    .limit(1)
  if (!own) return false

  if (input.label === "") {
    await db.delete(sessionLabel).where(eq(sessionLabel.sessionId, own.id))
    return true
  }
  await db
    .insert(sessionLabel)
    .values({ sessionId: own.id, label: input.label, updatedAt: now })
    .onConflictDoUpdate({ target: sessionLabel.sessionId, set: { label: input.label, updatedAt: now } })
  return true
}

/** Closes one session, or every other one when there is no `id`. Never the current one. */
export async function closeSessions(
  { db }: Deps,
  input: { userId: string; currentId: string; id?: string },
): Promise<void> {
  // The names go with their sessions (ON DELETE CASCADE).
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
