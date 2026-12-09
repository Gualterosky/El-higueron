import "server-only"
import { eq } from "drizzle-orm"
import { buildPhoneCodeView, type PhoneCodeView } from "@/lib/auth/phone-code-view"
import { findLatestAccountRequest, type PhoneRequestPurpose } from "@/lib/auth/phone-codes"
import { db } from "@/lib/db"
import { user } from "@/lib/db/schema"

/** A rejected new phone of "My profile" is shown this long; the account keeps its old one. */
const REJECTED_PROFILE_DAYS = 7

/**
 * What /cuenta and "My profile" say about the phone (system_architecture.md 35).
 * - pending: "We are verifying your number", with the code to send.
 * - rejected: the team could not verify it; the person may ask again.
 * - unverified: a phone that was never verified and has no request.
 */
export type PhoneNotice =
  | { kind: "pending"; purpose: PhoneRequestPurpose; view: PhoneCodeView }
  | { kind: "rejected"; purpose: PhoneRequestPurpose; phone: string; reason: string | null }
  | { kind: "unverified"; phone: string }

export async function getPhoneNotice(userId: string, now = new Date()): Promise<PhoneNotice | null> {
  const [[account], latest] = await Promise.all([
    db
      .select({ phone: user.phoneNumber, verified: user.phoneNumberVerified })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1),
    findLatestAccountRequest({ db }, userId),
  ])
  if (!account) return null
  const purpose = latest?.purpose as PhoneRequestPurpose | undefined

  if (latest && purpose && latest.status === "pending") {
    return { kind: "pending", purpose, view: buildPhoneCodeView(latest.code, latest.phone, latest.locale) }
  }
  if (latest && purpose && latest.status === "rejected") {
    const recent =
      latest.reviewedAt && now.getTime() - latest.reviewedAt.getTime() < REJECTED_PROFILE_DAYS * 86_400_000
    const stillUnverified = account.phone === latest.phone && !account.verified
    if (purpose === "perfil" ? recent : stillUnverified) {
      return { kind: "rejected", purpose, phone: latest.phone, reason: latest.rejectReason }
    }
  }
  if (account.phone && !account.verified) return { kind: "unverified", phone: account.phone }
  return null
}
