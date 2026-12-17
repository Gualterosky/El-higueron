import { eq } from "drizzle-orm"
import { db as appDb } from "@/lib/db"
import { rateLimit } from "@/lib/db/schema"
import { hashRateLimitKey } from "@/lib/rate-limit/rules"
import { consumeRateLimit } from "@/lib/rate-limit/store"

/**
 * Daily limit of the AI of the Beta pages. The limits of lib/rate-limit never stop the team;
 * this one does, because only administrators use these pages and every call costs money.
 */

export const DAILY_AI_CALLS = 150
const DAY_SECONDS = 24 * 60 * 60

const key = () => hashRateLimitKey(`beta_ia:total:${DAY_SECONDS}`)

/** Counts one call. Without the database there is no count, so there is no call either. */
export async function takeAiCall(): Promise<boolean> {
  try {
    return (await consumeRateLimit([{ key: key(), max: DAILY_AI_CALLS, seconds: DAY_SECONDS }])).allowed
  } catch (error) {
    console.error("[beta-ia] the daily count failed, the call is not made:", error)
    return false
  }
}

/** Calls made in the current day (it starts with the first one). null = unknown. */
export async function usedAiCalls(db: Pick<typeof appDb, "select"> = appDb): Promise<number | null> {
  try {
    const [row] = await db
      .select({ hits: rateLimit.hits, resetAt: rateLimit.resetAt })
      .from(rateLimit)
      .where(eq(rateLimit.key, key()))
      .limit(1)
    return row && row.resetAt > new Date() ? Math.min(row.hits, DAILY_AI_CALLS) : 0
  } catch {
    return null
  }
}
