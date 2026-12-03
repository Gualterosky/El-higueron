import { revalidatePath } from "next/cache"
import { NextResponse, type NextRequest } from "next/server"
import { deleteClosedAccounts } from "@/lib/auth/close-account"
import { deleteOldEmailCodes } from "@/lib/auth/email-codes"
import { sendSecurityNotice } from "@/lib/auth/security-notice"
import { isCronRequest } from "@/lib/cron/authorize"
import { db } from "@/lib/db"
import { deletePendingMedia } from "@/lib/media/cloudinary-delete"
import { processPendingReservationJobs } from "@/lib/reservas/jobs"
import { releaseOldPendingReservations } from "@/lib/reservas/release"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  if (!isCronRequest(request.headers)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  try {
    await deleteOldEmailCodes({ db })
  } catch (error) {
    // Cleaning must not stop the pending emails below.
    console.error("[auth] old codes could not be deleted:", error)
  }
  try {
    const deleted = await deleteClosedAccounts({ db })
    for (const { email, locale } of deleted) sendSecurityNotice(email, "account_deleted", locale)
    // Their posts also leave the public pages.
    if (deleted.length > 0) revalidatePath("/", "layout")
  } catch (error) {
    console.error("[auth] the closed accounts could not be deleted:", error)
  }
  try {
    await deletePendingMedia({ db })
  } catch (error) {
    console.error("[media] the files of deleted accounts could not be removed:", error)
  }
  try {
    // Before the pending emails: the ones of these releases leave in the same run.
    const released = await releaseOldPendingReservations({ db })
    // The public calendar shows the free places again.
    if (released.length > 0) revalidatePath("/", "layout")
  } catch (error) {
    console.error("[reservas] old pending requests could not be released:", error)
  }
  try {
    const processed = await processPendingReservationJobs(10)
    return NextResponse.json({ processed })
  } catch (error) {
    console.error("[reservas] reservation-sync cron failed:", error)
    return NextResponse.json({ error: "failed" }, { status: 500 })
  }
}
