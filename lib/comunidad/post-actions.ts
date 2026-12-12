"use server"

import { and, eq, isNotNull, ne } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { z } from "zod"
import { getModeratorSession } from "@/lib/auth/guards"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { db } from "@/lib/db"
import { communityPost } from "@/lib/db/schema"
import { getCommunityDisplayStatus, isContactVisible } from "@/lib/comunidad/shared"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { sendPostCreatedNotifications } from "@/lib/email/post-notifications"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"
import { boundedArray } from "@/lib/validation"
import { isValidModeration, postIdSchema, type PostStatus } from "@/lib/posts/shared"
import {
  communityActivitySchema,
  communityEventStatusSchema,
  experienceLevelSchema,
  filterLogisticsTags,
  type CommunityEventStatus,
} from "@/lib/comunidad/shared"

const submitSchema = z
  .object({
    authorName: z.string().trim().min(2).max(100),
    contactInfo: z.string().trim().min(3).max(200),
    activity: communityActivitySchema,
    eventDate: isoDateSchema,
    locationText: z.string().trim().max(200).default(""),
    level: experienceLevelSchema.optional().nullable(),
    gradeDetail: z.string().trim().max(100).optional().nullable(),
    logisticsTags: boundedArray(z.string().trim().max(60), 20).default([]),
    maxParticipants: z.number().int().min(1).max(50).optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
    locale: z.enum(["es", "en"]).optional(),
    privacyConsent: z.boolean().refine(Boolean),
    publicContactConsent: z.boolean().refine(Boolean),
  })
  .superRefine((data, ctx) => {
    if (data.eventDate < bogotaToday()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["eventDate"], message: "invalid_date" })
    }
  })

export type CommunityPostInput = z.infer<typeof submitSchema>

export async function submitCommunityPostAction(
  data: CommunityPostInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = submitSchema.safeParse(data)
  if (!parsed.success) return { ok: false, error: "Datos inválidos" }
  if (await isRateLimited("publicacion", [parsed.data.contactInfo])) return { ok: false, error: "rate_limited" }

  try {
    const contactId = await upsertContactFromSubmission({
      raw: parsed.data.contactInfo,
      name: parsed.data.authorName,
      source: "comunidad",
    })

    const logisticsTags = filterLogisticsTags(parsed.data.activity, parsed.data.logisticsTags)

    const id = crypto.randomUUID()
    await db.batch([db.insert(communityPost).values({
      id,
      authorName: parsed.data.authorName,
      contactInfo: parsed.data.contactInfo,
      contactId,
      publicContactConsentAt: new Date(),
      activity: parsed.data.activity,
      eventDate: parsed.data.eventDate,
      locationText: parsed.data.locationText,
      level: parsed.data.level ?? null,
      gradeDetail: parsed.data.gradeDetail?.trim() || null,
      logisticsTags: logisticsTags.length ? logisticsTags : null,
      maxParticipants: parsed.data.maxParticipants ?? null,
      notes: parsed.data.notes?.trim() || null,
      status: "pending",
      eventStatus: "open",
    }), consentInsert("comunidad", id), consentInsert("comunidad", id, "public_contact")])
    after(() => sendPostCreatedNotifications({
      type: "comunidad",
      authorName: parsed.data.authorName,
      contactInfo: parsed.data.contactInfo,
      comment: parsed.data.notes?.trim() ?? "",
      locale: parsed.data.locale,
      plan: {
        activity: parsed.data.activity,
        eventDate: parsed.data.eventDate,
        locationText: parsed.data.locationText,
        level: parsed.data.level ?? null,
        maxParticipants: parsed.data.maxParticipants ?? null,
      },
    }))
    return { ok: true }
  } catch (error) {
    console.error("[comunidad] submitCommunityPostAction failed:", error)
    return { ok: false, error: "Error al guardar" }
  }
}

// ── Moderation (administrador / staff only) ──────────────────────────────────

export async function updateCommunityPostStatusAction(
  id: string,
  status: PostStatus
): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!isValidModeration(id, status)) return { ok: false }

  try {
    await db.update(communityPost).set({ status }).where(eq(communityPost.id, id))
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[comunidad] updateCommunityPostStatusAction failed:", error)
    return { ok: false }
  }
}

/** Lets a moderator manually cancel/reopen a plan (e.g. the organizer asked
 *  by contact/WhatsApp because they can't get to the automated form). Expired
 *  is never set here — it's always derived from `eventDate`. */
export async function updateCommunityEventStatusAction(
  id: string,
  eventStatus: CommunityEventStatus
): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!postIdSchema.safeParse(id).success) return { ok: false }
  if (!communityEventStatusSchema.safeParse(eventStatus).success) return { ok: false }

  try {
    await db.update(communityPost).set({ eventStatus }).where(eq(communityPost.id, id))
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[comunidad] updateCommunityEventStatusAction failed:", error)
    return { ok: false }
  }
}

export async function deleteCommunityPostAction(id: string): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!postIdSchema.safeParse(id).success) return { ok: false }

  try {
    await db.delete(communityPost).where(eq(communityPost.id, id))
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[comunidad] deleteCommunityPostAction failed:", error)
    return { ok: false }
  }
}


export type RevealContactResult =
  | { ok: true; contactInfo: string }
  | { ok: false; error: "not_available" | "rate_limited" | "failed" }

/**
 * The contact of an open plan, when its author agreed to show it. It is asked for with a click
 * and limited per connection, so a robot cannot collect them all by reading the page.
 */
export async function revealCommunityContactAction(postId: string): Promise<RevealContactResult> {
  if (!postIdSchema.safeParse(postId).success) return { ok: false, error: "not_available" }
  if (await isRateLimited("contacto_comunidad")) return { ok: false, error: "rate_limited" }
  try {
    const [post] = await db
      .select({
        contactInfo: communityPost.contactInfo,
        eventDate: communityPost.eventDate,
        eventStatus: communityPost.eventStatus,
      })
      .from(communityPost)
      .where(and(eq(communityPost.id, postId), ne(communityPost.status, "hidden"), isNotNull(communityPost.publicContactConsentAt)))
      .limit(1)
    if (!post || !isContactVisible(getCommunityDisplayStatus(post))) return { ok: false, error: "not_available" }
    return { ok: true, contactInfo: post.contactInfo }
  } catch (error) {
    console.error("[comunidad] revealCommunityContactAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
