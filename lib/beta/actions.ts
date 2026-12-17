"use server"

import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { db } from "@/lib/db"
import { betaClimbLog, betaRouteTip, communityJoin, communityPost, giftVoucher } from "@/lib/db/schema"
import { isCommunityEventExpired } from "@/lib/comunidad/shared"
import { MURO_ROUTES } from "@/lib/muro/routes"
import { getSiteSettings } from "@/lib/site-settings"
import { guarded, invalid, type BetaIdeaResult, type Plain } from "./guard"
import { LINE_VALUES, LOG_STATUSES, canMark, type LogStatus } from "./libreta"
import { MAX_TIP_LENGTH, TIP_KINDS, clampProgress } from "./line-position"
import {
  MAX_MESSAGE_LENGTH,
  MAX_NAME_LENGTH,
  VOUCHER_KINDS,
  VOUCHER_STATUSES,
  canMoveVoucher,
  generateVoucherCode,
  isVoucherStatus,
  normalizeCode,
  normalizeVoucher,
  voucherAmount,
} from "./voucher"

/**
 * Actions of the Beta ideas (system_architecture.md, section 45). Each one starts by checking that
 * an administrator is asking: they are public addresses even if the pages are not.
 */

export type { BetaIdeaError, BetaIdeaResult } from "./guard"

// ---------------------------------------------------------------- Libreta de escalada

const markSchema = z.object({
  routeId: z.string().refine((value) => LINE_VALUES.includes(value)),
  status: z.enum([...LOG_STATUSES, "none"]),
  doneOn: isoDateSchema.nullish(),
})

/** Marks a line as done or as a project, or clears the mark ("none"). */
export async function markLineAction(input: z.input<typeof markSchema>): Promise<BetaIdeaResult> {
  const parsed = markSchema.safeParse(input)
  if (!parsed.success) return invalid
  const { routeId, status, doneOn } = parsed.data
  if (status !== "none" && !canMark(routeId, status)) return invalid
  if (doneOn && doneOn > bogotaToday()) return invalid

  return guarded(async (userId) => {
    if (status === "none") {
      await db.delete(betaClimbLog).where(and(eq(betaClimbLog.userId, userId), eq(betaClimbLog.routeId, routeId)))
      return { ok: true }
    }
    const row = { status: status satisfies LogStatus, doneOn: status === "done" ? (doneOn ?? bogotaToday()) : null, updatedAt: new Date() }
    await db.insert(betaClimbLog).values({ userId, routeId, ...row }).onConflictDoUpdate({ target: [betaClimbLog.userId, betaClimbLog.routeId], set: row })
    return { ok: true }
  })
}

// ---------------------------------------------------------------- Beta sobre la línea

const tipSchema = z.object({
  routeId: z.string().refine((value) => MURO_ROUTES.some((route) => route.id === value)),
  kind: z.enum(TIP_KINDS),
  position: z.number().transform(clampProgress),
  body: z.string().trim().min(3).max(MAX_TIP_LENGTH),
})

export async function addTipAction(input: z.input<typeof tipSchema>): Promise<BetaIdeaResult<{ id: string }>> {
  const parsed = tipSchema.safeParse(input)
  if (!parsed.success) return invalid
  return guarded(async (userId) => {
    const id = randomUUID()
    await db.insert(betaRouteTip).values({ id, userId, ...parsed.data })
    return { ok: true, id }
  })
}

/** Any administrator can remove a tip: the page is for the team to review what people would write. */
export async function deleteTipAction(id: string): Promise<BetaIdeaResult> {
  if (!z.uuid().safeParse(id).success) return invalid
  return guarded(async () => {
    await db.delete(betaRouteTip).where(eq(betaRouteTip.id, id))
    return { ok: true }
  })
}

// ---------------------------------------------------------------- ¿Quién va?

const postIdSchema = z.string().trim().min(1).max(100)

async function openPlan(postId: string) {
  const [post] = await db
    .select({ eventDate: communityPost.eventDate })
    .from(communityPost)
    .where(and(eq(communityPost.id, postId), eq(communityPost.status, "approved"), eq(communityPost.eventStatus, "open")))
    .limit(1)
  return post && !isCommunityEventExpired(post.eventDate) ? post : null
}

export async function joinPlanAction(postId: string): Promise<BetaIdeaResult> {
  const parsed = postIdSchema.safeParse(postId)
  if (!parsed.success) return invalid
  return guarded<Plain>(async (userId) => {
    if (!(await openPlan(parsed.data))) return { ok: false, error: "not_found" }
    await db.insert(communityJoin).values({ postId: parsed.data, userId }).onConflictDoNothing()
    return { ok: true }
  })
}

export async function cancelJoinAction(postId: string): Promise<BetaIdeaResult> {
  const parsed = postIdSchema.safeParse(postId)
  if (!parsed.success) return invalid
  return guarded(async (userId) => {
    await db.delete(communityJoin).where(and(eq(communityJoin.postId, parsed.data), eq(communityJoin.userId, userId)))
    return { ok: true }
  })
}

const answerSchema = z.object({ postId: postIdSchema, userId: z.string().trim().min(1).max(100), answer: z.enum(["accepted", "declined"]) })

/** The team answers for the author of the plan until plans have an owner account (section 45). */
export async function answerJoinAction(input: z.input<typeof answerSchema>): Promise<BetaIdeaResult> {
  const parsed = answerSchema.safeParse(input)
  if (!parsed.success) return invalid
  const { postId, userId: asker, answer } = parsed.data
  return guarded<Plain>(async () => {
    if (!(await openPlan(postId))) return { ok: false, error: "not_found" }
    const changed = await db
      .update(communityJoin)
      .set({ status: answer, answeredAt: new Date() })
      .where(and(eq(communityJoin.postId, postId), eq(communityJoin.userId, asker)))
      .returning({ postId: communityJoin.postId })
    return changed.length > 0 ? { ok: true } : { ok: false, error: "not_found" }
  })
}

// ---------------------------------------------------------------- Bono de regalo

const voucherSchema = z.object({
  kind: z.enum(VOUCHER_KINDS),
  people: z.number().int().min(1),
  nights: z.number().int().min(1),
  recipientName: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  message: z.string().trim().max(MAX_MESSAGE_LENGTH).default(""),
})

export async function createVoucherAction(input: z.input<typeof voucherSchema>): Promise<BetaIdeaResult<{ code: string }>> {
  const parsed = voucherSchema.safeParse(input)
  if (!parsed.success) return invalid
  const { recipientName, message } = parsed.data
  const options = normalizeVoucher(parsed.data)

  return guarded(async (userId) => {
    const amount = voucherAmount(options, (await getSiteSettings()).prices)
    // A repeated code is almost impossible; trying again is cheaper than checking first.
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateVoucherCode()
      const created = await db
        .insert(giftVoucher)
        .values({ code, ...options, amount, recipientName, message, createdBy: userId })
        .onConflictDoNothing()
        .returning({ code: giftVoucher.code })
      if (created.length > 0) return { ok: true, code }
    }
    return { ok: false, error: "failed" }
  })
}

const moveSchema = z.object({ code: z.string().min(1).max(40), to: z.enum(VOUCHER_STATUSES) })

/** Confirms the payment, marks the voucher as used or cancels it. Only the allowed steps (voucher.ts). */
export async function moveVoucherAction(input: z.input<typeof moveSchema>): Promise<BetaIdeaResult> {
  const parsed = moveSchema.safeParse(input)
  const code = parsed.success ? normalizeCode(parsed.data.code) : null
  if (!parsed.success || !code) return invalid
  return changeVoucher(code, parsed.data.to)
}

/** The team types the code a visitor shows at the entrance: it is marked as used if it was paid. */
export async function redeemVoucherAction(rawCode: string): Promise<BetaIdeaResult<{ code: string }>> {
  const code = normalizeCode(String(rawCode))
  if (!code) return invalid
  const result = await changeVoucher(code, "redeemed")
  return result.ok ? { ok: true, code } : result
}

async function changeVoucher(code: string, to: z.infer<typeof moveSchema>["to"]): Promise<BetaIdeaResult> {
  return guarded<Plain>(async () => {
    const [current] = await db.select({ status: giftVoucher.status }).from(giftVoucher).where(eq(giftVoucher.code, code)).limit(1)
    if (!current) return { ok: false, error: "not_found" }
    if (!isVoucherStatus(current.status) || !canMoveVoucher(current.status, to)) return { ok: false, error: "conflict" }
    const now = new Date()
    // The old status is part of the WHERE: two people pressing at once cannot both win.
    const changed = await db
      .update(giftVoucher)
      .set({ status: to, ...(to === "paid" && { paidAt: now }), ...(to === "redeemed" && { redeemedAt: now }) })
      .where(and(eq(giftVoucher.code, code), eq(giftVoucher.status, current.status)))
      .returning({ code: giftVoucher.code })
    return changed.length > 0 ? { ok: true } : { ok: false, error: "conflict" }
  })
}
