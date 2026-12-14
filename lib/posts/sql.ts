import { eq, notInArray, sql, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"
import { POST_CATEGORIES, URGENCY_RANK, type PostCategory } from "@/lib/posts/shared"

/** Rules of the publication lists written as SQL, for the public feeds and the panel. */

/** Same rule as `normalizePostCategory`: anything that is not another category is a review. */
export function categoryWhere(column: AnyPgColumn, category: PostCategory | "all"): SQL | undefined {
  if (category === "all") return undefined
  if (category === "review") {
    return notInArray(column, POST_CATEGORIES.filter((c) => c !== "review"))
  }
  return eq(column, category)
}

/** Incidents first, the most urgent first (a missing urgency counts as low). */
export function incidentPriority(categoryColumn: AnyPgColumn, urgencyColumn: AnyPgColumn): SQL {
  const ranks = Object.entries(URGENCY_RANK).map(
    ([level, rank]) => sql`when ${urgencyColumn} = ${level} then ${rank}`,
  )
  return sql`case when ${categoryColumn} = 'incident' then 100 + (case when ${urgencyColumn} is null then ${URGENCY_RANK.low} ${sql.join(ranks, sql` `)} else 0 end) else 0 end`
}
