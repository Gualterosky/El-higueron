import { timingSafeEqual } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"
import { processPendingReservationJobs } from "@/lib/reservas/jobs"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  const provided = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? ""
  // Compare bytes: non-ASCII input can match in characters but not in bytes,
  // and timingSafeEqual throws when the lengths differ.
  const expectedBytes = Buffer.from(secret ?? "")
  const providedBytes = Buffer.from(provided)
  if (!secret || providedBytes.length !== expectedBytes.length ||
    !timingSafeEqual(providedBytes, expectedBytes)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  try {
    const processed = await processPendingReservationJobs(10)
    return NextResponse.json({ processed })
  } catch (error) {
    console.error("[reservas] reservation-sync cron failed:", error)
    return NextResponse.json({ error: "failed" }, { status: 500 })
  }
}
