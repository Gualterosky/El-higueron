"use server"

import { eq } from "drizzle-orm"
import { updateTag } from "next/cache"
import { PUBLIC_REVIEWS_TAG } from "@/lib/reviews/aggregate"
import { after } from "next/server"
import { z } from "zod"
import { getModeratorSession } from "@/lib/auth/guards"
import { db } from "@/lib/db"
import { campingPost } from "@/lib/db/schema"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { sendPostCreatedNotifications } from "@/lib/email/post-notifications"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"
import {
  experienceDateSchema,
  experiencePostFields,
  experiencePostValues,
  isValidModeration,
  postIdSchema,
  refineExperiencePost,
  CATEGORY_REQUIRES_RATING,
  type PostStatus,
} from "@/lib/posts/shared"

const submitSchema = z
  .object({
    ...experiencePostFields,
    visitDate: experienceDateSchema,
  })
  .superRefine(refineExperiencePost)

export type CampingPostInput = z.infer<typeof submitSchema>

export async function submitCampingPostAction(
  data: CampingPostInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = submitSchema.safeParse(data)
  if (!parsed.success) return { ok: false, error: "Datos inválidos" }
  if (await isRateLimited("publicacion", [parsed.data.contactInfo])) return { ok: false, error: "rate_limited" }

  const values = experiencePostValues(parsed.data)

  try {
    const contactId = await upsertContactFromSubmission({
      raw: parsed.data.contactInfo,
      name: parsed.data.authorName,
      source: "camping",
    })

    const id = crypto.randomUUID()
    await db.batch([db.insert(campingPost).values({
      id,
      authorName: parsed.data.authorName,
      visitDate: parsed.data.visitDate,
      category: parsed.data.category,
      comment: parsed.data.comment,
      contactInfo: parsed.data.contactInfo,
      contactId,
      ...values,
      status: "pending",
    }), consentInsert("camping", id)])
    after(() => sendPostCreatedNotifications({
      type: "camping",
      authorName: parsed.data.authorName,
      contactInfo: parsed.data.contactInfo,
      comment: parsed.data.comment,
      locale: parsed.data.locale,
      category: parsed.data.category,
      urgencyLevel: values.urgencyLevel,
      rating: parsed.data.category === CATEGORY_REQUIRES_RATING ? values.rating : null,
      mediaUrls: values.mediaUrls,
      socialMediaUrl: values.socialMediaUrl,
    }))
    return { ok: true }
  } catch (error) {
    console.error("[camping] submitCampingPostAction failed:", error)
    return { ok: false, error: "Error al guardar" }
  }
}

// ── Moderation (administrador / staff only) ──────────────────────────────────

export async function updateCampingPostStatusAction(
  id: string,
  status: PostStatus
): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!isValidModeration(id, status)) return { ok: false }

  try {
    await db.update(campingPost).set({ status }).where(eq(campingPost.id, id))
    updateTag(PUBLIC_REVIEWS_TAG)
    return { ok: true }
  } catch (error) {
    console.error("[camping] updateCampingPostStatusAction failed:", error)
    return { ok: false }
  }
}

export async function deleteCampingPostAction(id: string): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!postIdSchema.safeParse(id).success) return { ok: false }

  try {
    await db.delete(campingPost).where(eq(campingPost.id, id))
    updateTag(PUBLIC_REVIEWS_TAG)
    return { ok: true }
  } catch (error) {
    console.error("[camping] deleteCampingPostAction failed:", error)
    return { ok: false }
  }
}
