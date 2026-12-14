import { revalidateTag } from "next/cache"
import { NextResponse, type NextRequest } from "next/server"
import { deleteClosedAccounts } from "@/lib/auth/close-account"
import { auth } from "@/lib/auth"
import { deleteOldPlanContacts } from "@/lib/comunidad/cleanup"
import { deleteOldEmailCodes } from "@/lib/auth/email-codes"
import { expirePendingPhoneRequests } from "@/lib/auth/phone-codes"
import { releaseUnprovedPhone } from "@/lib/auth/phone-verification"
import { deleteOldSecurityAlerts } from "@/lib/auth/security-alerts"
import { sendSecurityNotice } from "@/lib/auth/security-notice"
import { isCronRequest } from "@/lib/cron/authorize"
import { db } from "@/lib/db"
import { deletePendingMedia } from "@/lib/media/cloudinary-delete"
import { deleteOrphanMedia } from "@/lib/media/orphan-cleanup"
import { processPendingReservationJobs } from "@/lib/reservas/jobs"
import { releaseOldPendingReservations } from "@/lib/reservas/release"
import { PUBLIC_REVIEWS_TAG } from "@/lib/reviews/aggregate"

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
    await deleteOldSecurityAlerts(db)
  } catch (error) {
    console.error("[auth] old security alerts could not be deleted:", error)
  }
  try {
    await deleteOldPlanContacts({ db })
  } catch (error) {
    console.error("[comunidad] old plan contacts could not be deleted:", error)
  }
  try {
    // Nobody proved these numbers in a week: they stop holding an account's phone.
    const expired = await expirePendingPhoneRequests({ db })
    for (const row of expired) await releaseUnprovedPhone({ auth, db }, row)
  } catch (error) {
    console.error("[phone-review] old pending requests could not be closed:", error)
  }
  try {
    const deleted = await deleteClosedAccounts({ db })
    for (const { email, locale } of deleted) sendSecurityNotice(email, "account_deleted", locale)
    // Their posts also leave the public pages.
    if (deleted.length > 0) revalidateTag(PUBLIC_REVIEWS_TAG, { expire: 0 })
  } catch (error) {
    console.error("[auth] the closed accounts could not be deleted:", error)
  }
  try {
    await deletePendingMedia({ db })
  } catch (error) {
    console.error("[media] the files of deleted accounts could not be removed:", error)
  }
  try {
    // Once a day (this cron runs every hour): uploads that no post ever used.
    if (new Date().getUTCHours() === 9) await deleteOrphanMedia({ db })
  } catch (error) {
    console.error("[media] the unused uploads could not be removed:", error)
  }
  try {
    // Before the pending emails: the ones of these releases leave in the same run.
    // Nothing to invalidate: the pages that show free places are never cached.
    await releaseOldPendingReservations({ db })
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
