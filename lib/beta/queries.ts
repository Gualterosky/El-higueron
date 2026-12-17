import { and, asc, desc, eq, gte, inArray } from "drizzle-orm"
import { db } from "@/lib/db"
import { arrivalPass, betaClimbLog, betaRouteTip, communityJoin, communityPost, giftVoucher, user } from "@/lib/db/schema"
import { isCommunityEventExpired } from "@/lib/comunidad/shared"
import { isVisitorActivity } from "@/lib/ingresos/types"
import { getSiteSettings } from "@/lib/site-settings"
import { isPassStatus, passTotal, type GatePass, type PassRow } from "./pass"
import { isLogStatus, type LogEntry } from "./libreta"
import { isTipKind, type Tip } from "./line-position"
import { isVoucherKind, isVoucherStatus, type VoucherKind, type VoucherStatus } from "./voucher"

/** Reads of the Beta ideas (system_architecture.md, section 45). Server only. */

/** The page still opens if the migration 0058 is not applied yet: it says so instead of failing. */
export async function readBeta<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read()
  } catch (error) {
    console.error("[beta-ideas]", error)
    return null
  }
}

export type LogRow = LogEntry & { doneOn: string | null }

export async function getClimbLog(userId: string): Promise<LogRow[]> {
  const rows = await db
    .select({ routeId: betaClimbLog.routeId, status: betaClimbLog.status, doneOn: betaClimbLog.doneOn })
    .from(betaClimbLog)
    .where(eq(betaClimbLog.userId, userId))
  return rows.flatMap((row) => (isLogStatus(row.status) ? [{ routeId: row.routeId, status: row.status, doneOn: row.doneOn }] : []))
}

/** Every tip of the wall; `mine` marks the ones of the person who is looking. */
export async function getTips(viewerId: string): Promise<Tip[]> {
  const rows = await db
    .select({
      id: betaRouteTip.id,
      routeId: betaRouteTip.routeId,
      kind: betaRouteTip.kind,
      position: betaRouteTip.position,
      body: betaRouteTip.body,
      userId: betaRouteTip.userId,
      author: user.name,
    })
    .from(betaRouteTip)
    .innerJoin(user, eq(user.id, betaRouteTip.userId))
    .orderBy(asc(betaRouteTip.position), asc(betaRouteTip.createdAt))
    .limit(500)
  return rows.flatMap((row) =>
    isTipKind(row.kind)
      ? [{ id: row.id, routeId: row.routeId, kind: row.kind, position: row.position, body: row.body, author: row.author, mine: row.userId === viewerId }]
      : [],
  )
}

export type JoinStatus = "pending" | "accepted" | "declined"

export type PlanCard = {
  id: string
  authorName: string
  activity: string
  eventDate: string
  locationText: string
  level: string | null
  gradeDetail: string | null
  maxParticipants: number | null
  notes: string | null
  /** People already accepted in the plan. */
  accepted: number
  /** What the person who is looking asked, if anything. */
  myStatus: JoinStatus | null
  /** Contact of the plan: only when the person's request was accepted and the author agreed to share it. */
  contact: string | null
}

export type JoinRow = { postId: string; userId: string; userName: string; status: JoinStatus }

const isJoinStatus = (value: string): value is JoinStatus => value === "pending" || value === "accepted" || value === "declined"

/** Open plans from today on, and every request to join them. The contact only travels when accepted. */
export async function getWhoGoes(viewerId: string, today: string): Promise<{ plans: PlanCard[]; joins: JoinRow[] }> {
  const posts = await db
    .select({
      id: communityPost.id,
      authorName: communityPost.authorName,
      activity: communityPost.activity,
      eventDate: communityPost.eventDate,
      locationText: communityPost.locationText,
      level: communityPost.level,
      gradeDetail: communityPost.gradeDetail,
      maxParticipants: communityPost.maxParticipants,
      notes: communityPost.notes,
      contactInfo: communityPost.contactInfo,
      consent: communityPost.publicContactConsentAt,
    })
    .from(communityPost)
    .where(and(eq(communityPost.status, "approved"), eq(communityPost.eventStatus, "open"), gte(communityPost.eventDate, today)))
    .orderBy(asc(communityPost.eventDate), asc(communityPost.createdAt))
    .limit(60)
  const open = posts.filter((post) => !isCommunityEventExpired(post.eventDate, today))
  if (open.length === 0) return { plans: [], joins: [] }

  const rows = await db
    .select({ postId: communityJoin.postId, userId: communityJoin.userId, userName: user.name, status: communityJoin.status })
    .from(communityJoin)
    .innerJoin(user, eq(user.id, communityJoin.userId))
    .where(inArray(communityJoin.postId, open.map((post) => post.id)))
    .orderBy(asc(communityJoin.createdAt))
  const joins = rows.flatMap((row) => (isJoinStatus(row.status) ? [{ ...row, status: row.status }] : []))

  const plans = open.map(({ contactInfo, consent, ...post }) => {
    const mine = joins.find((join) => join.postId === post.id && join.userId === viewerId)
    return {
      ...post,
      accepted: joins.filter((join) => join.postId === post.id && join.status === "accepted").length,
      myStatus: mine?.status ?? null,
      contact: mine?.status === "accepted" && consent && contactInfo ? contactInfo : null,
    }
  })
  return { plans, joins }
}

export type VoucherRow = {
  code: string
  kind: VoucherKind
  people: number
  nights: number
  amount: number
  recipientName: string
  message: string
  status: VoucherStatus
  createdBy: string | null
  createdAt: string
}

export async function getVouchers(): Promise<VoucherRow[]> {
  const rows = await db
    .select({
      code: giftVoucher.code,
      kind: giftVoucher.kind,
      people: giftVoucher.people,
      nights: giftVoucher.nights,
      amount: giftVoucher.amount,
      recipientName: giftVoucher.recipientName,
      message: giftVoucher.message,
      status: giftVoucher.status,
      createdBy: user.name,
      createdAt: giftVoucher.createdAt,
    })
    .from(giftVoucher)
    .leftJoin(user, eq(user.id, giftVoucher.createdBy))
    .orderBy(desc(giftVoucher.createdAt))
    .limit(200)
  return rows.flatMap(({ kind, status, createdAt, ...row }) =>
    isVoucherKind(kind) && isVoucherStatus(status) ? [{ ...row, kind, status, createdAt: createdAt.toISOString() }] : [],
  )
}

const passColumns = {
  code: arrivalPass.code,
  activity: arrivalPass.activity,
  people: arrivalPass.people,
  climbers: arrivalPass.climbers,
  nights: arrivalPass.nights,
  arrivalDate: arrivalPass.arrivalDate,
  status: arrivalPass.status,
  createdAt: arrivalPass.createdAt,
}

type RawPass = Omit<PassRow, "activity" | "status" | "createdAt"> & { activity: string; status: string; createdAt: Date }

function toPassRow(row: RawPass): PassRow | null {
  const { activity, status, createdAt } = row
  return isVisitorActivity(activity) && isPassStatus(status) ? { ...row, activity, status, createdAt: createdAt.toISOString() } : null
}

/** The passes of one account, the newest first. */
export async function getMyPasses(userId: string): Promise<PassRow[]> {
  const rows = await db.select(passColumns).from(arrivalPass).where(eq(arrivalPass.userId, userId)).orderBy(desc(arrivalPass.createdAt)).limit(50)
  return rows.flatMap((row) => toPassRow(row) ?? [])
}

const gateColumns = { ...passColumns, owner: user.name, emergencyName: arrivalPass.emergencyName, emergencyPhone: arrivalPass.emergencyPhone }

function toGatePass(row: RawPass & { owner: string; emergencyName: string; emergencyPhone: string }, prices: { climbing: number; camping: number }): GatePass | null {
  const pass = toPassRow(row)
  return pass ? { ...pass, owner: row.owner, emergencyName: row.emergencyName, emergencyPhone: row.emergencyPhone, total: passTotal(pass, prices) } : null
}

/** For the entrance: the passes waiting for today. The emergency contact travels only here, to the team. */
export async function getTodayPasses(today: string): Promise<GatePass[]> {
  const [{ prices }, rows] = await Promise.all([
    getSiteSettings(),
    db
      .select(gateColumns)
      .from(arrivalPass)
      .innerJoin(user, eq(user.id, arrivalPass.userId))
      .where(and(eq(arrivalPass.arrivalDate, today), eq(arrivalPass.status, "issued")))
      .orderBy(asc(arrivalPass.createdAt))
      .limit(100),
  ])
  return rows.flatMap((row) => toGatePass(row, prices) ?? [])
}

/** One pass by its code, in any status. */
export async function getPassByCode(code: string): Promise<GatePass | null> {
  const [{ prices }, [row]] = await Promise.all([
    getSiteSettings(),
    db.select(gateColumns).from(arrivalPass).innerJoin(user, eq(user.id, arrivalPass.userId)).where(eq(arrivalPass.code, code)).limit(1),
  ])
  return row ? toGatePass(row, prices) : null
}
