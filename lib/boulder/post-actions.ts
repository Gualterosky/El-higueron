"use server"

import { eq } from "drizzle-orm"
import { updateTag } from "next/cache"
import { PUBLIC_REVIEWS_TAG } from "@/lib/reviews/aggregate"
import { after } from "next/server"
import { z } from "zod"
import { getModeratorSession } from "@/lib/auth/guards"
import { db } from "@/lib/db"
import { boulderPost } from "@/lib/db/schema"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { sendPostCreatedNotifications } from "@/lib/email/post-notifications"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"
import { boundedArray } from "@/lib/validation"
import { getBoulderBaseId, getBoulderProblemId, getBoulderProblemOptions } from "@/lib/boulder/boulders"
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

const PROBLEM_IDS = getBoulderProblemOptions().map((option) => option.value) as [string, ...string[]]

const submitSchema = z
  .object({
    ...experiencePostFields,
    visitDate: experienceDateSchema,
    // 0..n problems the visitor tagged. Optional: the aggregated /boulder form
    // lets visitors leave it empty, or pick several problems/boulders.
    problemIds: boundedArray(z.enum(PROBLEM_IDS), 20).default([]),
  })
  .superRefine(refineExperiencePost)

export type BoulderPostInput = z.infer<typeof submitSchema>

export async function submitBoulderPostAction(
  data: BoulderPostInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = submitSchema.safeParse(data)
  if (!parsed.success) return { ok: false, error: "Datos inválidos" }
  if (await isRateLimited("publicacion", [parsed.data.contactInfo])) return { ok: false, error: "rate_limited" }

  const values = experiencePostValues(parsed.data)

  const firstProblem = parsed.data.problemIds[0]

  try {
    const contactId = await upsertContactFromSubmission({
      raw: parsed.data.contactInfo,
      name: parsed.data.authorName,
      source: "boulder",
    })

    const id = crypto.randomUUID()
    await db.batch([db.insert(boulderPost).values({
      id,
      authorName: parsed.data.authorName,
      visitDate: parsed.data.visitDate,
      // Legacy fields kept for backward compatibility (see schema.ts note):
      // mirror the first tagged problem's ids, or "" when none was selected.
      boulderName: firstProblem ? getBoulderBaseId(firstProblem) : "",
      routeName: firstProblem ? getBoulderProblemId(firstProblem) ?? "" : "",
      problemIds: parsed.data.problemIds.length ? parsed.data.problemIds : null,
      category: parsed.data.category,
      comment: parsed.data.comment,
      contactInfo: parsed.data.contactInfo,
      contactId,
      ...values,
      status: "pending",
    }), consentInsert("boulder", id)])
    after(() => sendPostCreatedNotifications({
      type: "boulder",
      authorName: parsed.data.authorName,
      contactInfo: parsed.data.contactInfo,
      comment: parsed.data.comment,
      locale: parsed.data.locale,
      category: parsed.data.category,
      urgencyLevel: values.urgencyLevel,
      rating: parsed.data.category === CATEGORY_REQUIRES_RATING ? values.rating : null,
      problemIds: parsed.data.problemIds,
      mediaUrls: values.mediaUrls,
      socialMediaUrl: values.socialMediaUrl,
    }))
    return { ok: true }
  } catch (error) {
    console.error("[boulder] submitBoulderPostAction failed:", error)
    return { ok: false, error: "Error al guardar" }
  }
}

// ── Moderation (administrador / staff only) ──────────────────────────────────

export async function updateBoulderPostStatusAction(
  id: string,
  status: PostStatus
): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!isValidModeration(id, status)) return { ok: false }

  try {
    await db.update(boulderPost).set({ status }).where(eq(boulderPost.id, id))
    updateTag(PUBLIC_REVIEWS_TAG)
    return { ok: true }
  } catch (error) {
    console.error("[boulder] updateBoulderPostStatusAction failed:", error)
    return { ok: false }
  }
}

export async function deleteBoulderPostAction(id: string): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!postIdSchema.safeParse(id).success) return { ok: false }

  try {
    await db.delete(boulderPost).where(eq(boulderPost.id, id))
    updateTag(PUBLIC_REVIEWS_TAG)
    return { ok: true }
  } catch (error) {
    console.error("[boulder] deleteBoulderPostAction failed:", error)
    return { ok: false }
  }
}
