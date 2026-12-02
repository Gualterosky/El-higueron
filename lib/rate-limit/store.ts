import { sql } from "drizzle-orm"
import { db } from "@/lib/db"
import type { RateLimitEntry } from "./rules"

/**
 * Adds one hit to every entry and says whether all of them are within their
 * limit. One atomic statement, so simultaneous requests cannot slip through,
 * and the count is shared by all serverless instances.
 *
 * Throws on database errors; callers decide what to do. Not a Server Action and
 * no `server-only`: lib/auth.ts uses it and scripts/seed-admin.ts loads that file.
 */
export async function consumeRateLimit(
  input: RateLimitEntry[],
): Promise<{ allowed: boolean; retryAfter: number | null }> {
  if (input.length === 0) return { allowed: true, retryAfter: null }
  // Always the same order, so two requests never wait for each other's rows.
  const entries = [...input].sort((a, b) => (a.key < b.key ? -1 : 1))

  const result = await db.execute<{ key: string; hits: number; retry_after: number }>(buildConsumeQuery(entries))
  const limits = new Map(entries.map((entry) => [entry.key, entry.max]))
  const exceeded = result.rows.filter((row) => Number(row.hits) > (limits.get(row.key) ?? 0))
  if (exceeded.length === 0) return { allowed: true, retryAfter: null }
  return { allowed: false, retryAfter: Math.max(1, ...exceeded.map((row) => Number(row.retry_after))) }
}

/** Counts the hit (a finished window starts again at 1) and clears old rows. */
export function buildConsumeQuery(entries: RateLimitEntry[]) {
  const keys = sql.join(entries.map((entry) => sql`${entry.key}`), sql`, `)
  const values = sql.join(
    entries.map((entry) => sql`(${entry.key}, 1, now() + ${entry.seconds}::int * interval '1 second')`),
    sql`, `,
  )
  return sql`
    WITH purged AS (
      DELETE FROM rate_limit WHERE key IN (
        SELECT key FROM rate_limit WHERE reset_at < now() AND key NOT IN (${keys})
        LIMIT 100 FOR UPDATE SKIP LOCKED
      )
    )
    INSERT INTO rate_limit AS r (key, hits, reset_at) VALUES ${values}
    ON CONFLICT (key) DO UPDATE SET
      hits = CASE WHEN r.reset_at <= now() THEN 1 ELSE r.hits + 1 END,
      reset_at = CASE WHEN r.reset_at <= now() THEN excluded.reset_at ELSE r.reset_at END
    RETURNING r.key, r.hits, ceil(extract(epoch FROM r.reset_at - now()))::int AS retry_after
  `
}
