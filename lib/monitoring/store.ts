import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { db as appDb } from "@/lib/db"
import { errorEvent } from "@/lib/db/schema"
import type { ErrorEvent } from "./event"

type Db = Pick<typeof appDb, "select" | "update" | "delete" | "execute">

/** The table never grows without control, even if someone floods it. */
export const MAX_ERROR_ROWS = 1000
const KEEP_DAYS = 30

/**
 * Adds one error, or one more time to an error that is already there. A solved
 * error that happens again is opened again. Returns whether it must be notified:
 * at most once a day for each error.
 */
export async function saveErrorEvent(event: ErrorEvent, db: Db = appDb): Promise<{ notify: boolean }> {
  const result = await db.execute<{ notify: boolean }>(sql`
    WITH purged AS (
      DELETE FROM error_event WHERE last_seen_at < now() - ${KEEP_DAYS}::int * interval '1 day'
    ), saved AS (
      INSERT INTO error_event AS e
        (fingerprint, source, scope, message, stack, path, hits, first_seen_at, last_seen_at)
      SELECT ${event.fingerprint}::text, ${event.source}::text, ${event.scope}::text, ${event.message}::text,
        ${event.stack}::text, ${event.path}::text, 1, now(), now()
      WHERE (SELECT count(*) FROM error_event) < ${MAX_ERROR_ROWS}::int
        OR EXISTS (SELECT 1 FROM error_event WHERE fingerprint = ${event.fingerprint}::text)
      ON CONFLICT (fingerprint) DO UPDATE SET
        hits = e.hits + 1,
        last_seen_at = now(),
        resolved_at = NULL,
        stack = coalesce(excluded.stack, e.stack),
        path = coalesce(excluded.path, e.path)
      RETURNING e.fingerprint
    )
    SELECT EXISTS (SELECT 1 FROM saved) AND coalesce(
      (SELECT notified_at < now() - interval '1 day' FROM error_event WHERE fingerprint = ${event.fingerprint}::text),
      true
    ) AS notify
  `)
  return { notify: Boolean(result.rows[0]?.notify) }
}

/** True only for the first caller: two errors at once send one email. */
export async function claimNotification(fingerprint: string, db: Db = appDb): Promise<boolean> {
  const rows = await db
    .update(errorEvent)
    .set({ notifiedAt: sql`now()` })
    .where(
      and(
        eq(errorEvent.fingerprint, fingerprint),
        sql`(${errorEvent.notifiedAt} IS NULL OR ${errorEvent.notifiedAt} < now() - interval '1 day')`,
      ),
    )
    .returning({ fingerprint: errorEvent.fingerprint })
  return rows.length > 0
}

export async function listErrorEvents(db: Db = appDb) {
  return db
    .select()
    .from(errorEvent)
    .orderBy(sql`${errorEvent.resolvedAt} IS NOT NULL`, desc(errorEvent.lastSeenAt))
    .limit(200)
}

export async function resolveErrorEvent(fingerprint: string, db: Db = appDb): Promise<boolean> {
  const rows = await db
    .update(errorEvent)
    .set({ resolvedAt: sql`now()` })
    .where(and(eq(errorEvent.fingerprint, fingerprint), isNull(errorEvent.resolvedAt)))
    .returning({ fingerprint: errorEvent.fingerprint })
  return rows.length > 0
}

export async function deleteResolvedErrorEvents(db: Db = appDb): Promise<void> {
  await db.delete(errorEvent).where(sql`${errorEvent.resolvedAt} IS NOT NULL`)
}
