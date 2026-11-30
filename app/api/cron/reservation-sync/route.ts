import { timingSafeEqual } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"
import { processPendingReservationJobs } from "@/lib/reservas/jobs"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  const provided = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? ""
  if (!secret || provided.length !== secret.length ||
    !timingSafeEqual(Buffer.from(provided), Buffer.from(secret))) {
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
