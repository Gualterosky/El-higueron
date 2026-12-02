import { sql } from "drizzle-orm"
import { NextResponse } from "next/server"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

/** One database check every 15 s per instance, however many times this is called. */
const CACHE_MS = 15_000
let last: { ok: boolean; at: number } | null = null

/**
 * For an uptime service (e.g. UptimeRobot): 200 = the site and its database answer,
 * 503 = the database does not. It says nothing else on purpose.
 */
export async function GET() {
  if (!last || Date.now() - last.at > CACHE_MS) {
    try {
      await db.execute(sql`select 1`)
      last = { ok: true, at: Date.now() }
    } catch (error) {
      console.error("[health] the database did not answer:", error)
      last = { ok: false, at: Date.now() }
    }
  }
  return NextResponse.json(
    { status: last.ok ? "ok" : "error" },
    { status: last.ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  )
}
