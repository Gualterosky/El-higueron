import "server-only"
import { desc, eq, inArray, isNotNull } from "drizzle-orm"
import { countMyActivity, userContactIdsQuery, type MyActivityCounts } from "@/lib/cuenta/activity"
import { isPhoneAccountEmail } from "@/lib/auth/phone-account"
import { bogotaToday } from "@/lib/date"
import { db } from "@/lib/db"
import {
  climbPost,
  campingPost,
  boulderPost,
  postReply,
  reservation,
  contact,
  user,
} from "@/lib/db/schema"

/** Contacts of the person, with the rule of `userContactIdsQuery` (lib/cuenta/activity.ts). */
async function getUserContactIds(userId: string): Promise<string[]> {
  const rows = await userContactIdsQuery({ db }, userId)
  return rows.map((r) => r.id)
}

/** Counters of the /cuenta home page. Same rows as the two lists below. */
export async function getMyActivityCounts(userId: string): Promise<MyActivityCounts> {
  return countMyActivity({ db }, userId)
}

export type MyProfile = {
  name: string
  email: string | null
  phone: string | null
  /** Verified by the team (section 35). Without it, /cuenta hides what was done with it. */
  phoneVerified: boolean
}

export async function getMyProfile(sessionUser: {
  id: string
  name: string
  email: string
}): Promise<MyProfile> {
  const [row] = await db
    .select({ phone: user.phoneNumber, phoneVerified: user.phoneNumberVerified })
    .from(user)
    .where(eq(user.id, sessionUser.id))
    .limit(1)

  return {
    name: sessionUser.name,
    email: isPhoneAccountEmail(sessionUser.email) ? null : sessionUser.email,
    phone: row?.phone ?? null,
    phoneVerified: row?.phoneVerified ?? false,
  }
}

export type MyReservation = {
  id: string
  type: string
  arrivalDate: string
  numberOfPeople: number
  status: string
  createdAt: Date
  /** Same rule as `cancel_camping_by_visitor`, which is the one that decides. */
  canCancel: boolean
}

export async function getMyReservations(userId: string): Promise<MyReservation[]> {
  const contactIds = await getUserContactIds(userId)
  if (!contactIds.length) return []

  const rows = await db
    .select({
      id: reservation.id,
      viaEmail: isNotNull(contact.email),
      type: reservation.type,
      arrivalDate: reservation.arrivalDate,
      numberOfPeople: reservation.numberOfPeople,
      status: reservation.status,
      createdAt: reservation.createdAt,
    })
    .from(reservation)
    .innerJoin(contact, eq(reservation.contactId, contact.id))
    .where(inArray(reservation.contactId, contactIds))
    .orderBy(desc(reservation.createdAt))

  const today = bogotaToday()
  return rows.map(({ viaEmail, ...row }) => ({
    ...row,
    canCancel:
      Boolean(viaEmail) &&
      row.type === "camping" &&
      (row.status === "pending" || row.status === "confirmed") &&
      row.arrivalDate > today,
  }))
}

export type MyPublication =
  | {
      id: string
      kind: "muro"
      date: string
      content: string
      status: string
      createdAt: Date
    }
  | {
      id: string
      kind: "camping" | "boulder"
      date: string
      content: string
      status: string
      createdAt: Date
    }
  | {
      id: string
      kind: "reply"
      targetType: string
      targetId: string
      content: string
      status: string
      createdAt: Date
    }

export async function getMyPublications(userId: string): Promise<MyPublication[]> {
  const contactIds = await getUserContactIds(userId)
  if (!contactIds.length) return []

  const [climb, camping, boulder, replies] = await Promise.all([
    db
      .select({
        id: climbPost.id,
        date: climbPost.ascentDate,
        content: climbPost.comment,
        status: climbPost.status,
        createdAt: climbPost.createdAt,
      })
      .from(climbPost)
      .where(inArray(climbPost.contactId, contactIds))
      .orderBy(desc(climbPost.createdAt)),
    db
      .select({
        id: campingPost.id,
        date: campingPost.visitDate,
        content: campingPost.comment,
        status: campingPost.status,
        createdAt: campingPost.createdAt,
      })
      .from(campingPost)
      .where(inArray(campingPost.contactId, contactIds))
      .orderBy(desc(campingPost.createdAt)),
    db
      .select({
        id: boulderPost.id,
        date: boulderPost.visitDate,
        content: boulderPost.comment,
        status: boulderPost.status,
        createdAt: boulderPost.createdAt,
      })
      .from(boulderPost)
      .where(inArray(boulderPost.contactId, contactIds))
      .orderBy(desc(boulderPost.createdAt)),
    db
      .select({
        id: postReply.id,
        targetType: postReply.postType,
        targetId: postReply.postId,
        content: postReply.comment,
        status: postReply.status,
        createdAt: postReply.createdAt,
      })
      .from(postReply)
      .where(inArray(postReply.contactId, contactIds))
      .orderBy(desc(postReply.createdAt)),
  ])

  const publications: MyPublication[] = [
    ...climb.map((r) => ({ ...r, kind: "muro" as const })),
    ...camping.map((r) => ({ ...r, kind: "camping" as const })),
    ...boulder.map((r) => ({ ...r, kind: "boulder" as const })),
    ...replies.map((r) => ({ ...r, kind: "reply" as const })),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())

  return publications
}
