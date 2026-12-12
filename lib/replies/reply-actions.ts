"use server"

import { and, eq, ne } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { z } from "zod"
import { getModeratorSession } from "@/lib/auth/guards"
import { db } from "@/lib/db"
import {
  boulderPost,
  campingPost,
  climbPost,
  communityPost,
  equipmentPost,
  postReply,
} from "@/lib/db/schema"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { sendReplyApprovedNotification, sendReplyCreatedNotifications } from "@/lib/email/reply-notifications"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"
import { isValidModeration, postIdSchema, postTypeSchema, type PostStatus, type PostType } from "@/lib/posts/shared"

const submitSchema = z.object({
  postType: postTypeSchema,
  postId: postIdSchema,
  authorName: z.string().trim().min(2).max(100),
  comment: z.string().trim().min(5).max(2000),
  contactInfo: z.string().trim().min(3).max(200),
  locale: z.enum(["es", "en"]).optional(),
  privacyConsent: z.boolean().refine(Boolean),
})

const POST_TABLES = {
  muro: climbPost,
  camping: campingPost,
  boulder: boulderPost,
  equipos: equipmentPost,
  comunidad: communityPost,
} satisfies Record<PostType, unknown>

/** postReply has no real FK (posts live in 5 tables), so the parent is checked
 *  here: no replies to deleted, invented or hidden posts. */
async function isReplyablePost(postType: PostType, postId: string): Promise<boolean> {
  const table = POST_TABLES[postType]
  const [row] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, postId), ne(table.status, "hidden")))
    .limit(1)
  return Boolean(row)
}

export type ReplyInput = z.infer<typeof submitSchema>

export async function submitReplyAction(
  data: ReplyInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = submitSchema.safeParse(data)
  if (!parsed.success) return { ok: false, error: "Datos inválidos" }
  if (await isRateLimited("respuesta", [parsed.data.contactInfo])) return { ok: false, error: "rate_limited" }

  try {
    if (!(await isReplyablePost(parsed.data.postType, parsed.data.postId))) {
      return { ok: false, error: "Datos inválidos" }
    }

    const contactId = await upsertContactFromSubmission({
      raw: parsed.data.contactInfo,
      name: parsed.data.authorName,
      source: "reply",
    })

    const id = crypto.randomUUID()
    await db.batch([db.insert(postReply).values({
      id,
      postType: parsed.data.postType,
      postId: parsed.data.postId,
      authorName: parsed.data.authorName,
      comment: parsed.data.comment,
      contactInfo: parsed.data.contactInfo,
      contactId,
      status: "pending",
    }), consentInsert("reply", id)])
    after(() => sendReplyCreatedNotifications({
      postType: parsed.data.postType,
      postId: parsed.data.postId,
      authorName: parsed.data.authorName,
      contactInfo: parsed.data.contactInfo,
      comment: parsed.data.comment,
      locale: parsed.data.locale,
    }))
    return { ok: true }
  } catch (error) {
    console.error("[replies] submitReplyAction failed:", error)
    return { ok: false, error: "Error al guardar" }
  }
}

// ── Moderation (administrador / staff only) ──────────────────────────────────

export async function updateReplyStatusAction(
  id: string,
  status: PostStatus
): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!isValidModeration(id, status)) return { ok: false }

  try {
    // The author of the post is told once, the first time a pending reply is approved.
    const approved = status === "approved"
      ? await db.update(postReply).set({ status }).where(and(eq(postReply.id, id), eq(postReply.status, "pending"))).returning({ id: postReply.id })
      : []
    if (approved.length > 0) {
      after(() => sendReplyApprovedNotification(id))
    } else {
      await db.update(postReply).set({ status }).where(eq(postReply.id, id))
    }
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[replies] updateReplyStatusAction failed:", error)
    return { ok: false }
  }
}

export async function deleteReplyAction(id: string): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!postIdSchema.safeParse(id).success) return { ok: false }

  try {
    await db.delete(postReply).where(eq(postReply.id, id))
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[replies] deleteReplyAction failed:", error)
    return { ok: false }
  }
}
