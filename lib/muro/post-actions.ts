"use server"

import { eq } from "drizzle-orm"
import { updateTag } from "next/cache"
import { PUBLIC_REVIEWS_TAG } from "@/lib/reviews/aggregate"
import { after } from "next/server"
import { z } from "zod"
import { getModeratorSession } from "@/lib/auth/guards"
import { db } from "@/lib/db"
import { climbPost } from "@/lib/db/schema"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { sendPostCreatedNotifications } from "@/lib/email/post-notifications"
import { getMuroRouteOptions } from "@/lib/muro/routes"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"
import { boundedArray } from "@/lib/validation"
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

const ROUTE_IDS = getMuroRouteOptions().map((option) => option.value) as [string, ...string[]]

const submitSchema = z
  .object({
    ...experiencePostFields,
    ascentDate: experienceDateSchema,
    // 0..n routes the visitor tagged. Optional: the aggregated /muro form lets
    // visitors leave it empty, or pick several if they climbed multiple routes.
    routeIds: boundedArray(z.enum(ROUTE_IDS), 20).default([]),
  })
  .superRefine(refineExperiencePost)

export type ClimbPostInput = z.infer<typeof submitSchema>

export async function submitClimbPostAction(
  data: ClimbPostInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = submitSchema.safeParse(data)
  if (!parsed.success) return { ok: false, error: "Datos inválidos" }
  if (await isRateLimited("publicacion", [parsed.data.contactInfo])) return { ok: false, error: "rate_limited" }

  const values = experiencePostValues(parsed.data)

  try {
    const contactId = await upsertContactFromSubmission({
      raw: parsed.data.contactInfo,
      name: parsed.data.authorName,
      source: "muro",
    })

    const id = crypto.randomUUID()
    await db.batch([db.insert(climbPost).values({
      id,
      authorName: parsed.data.authorName,
      ascentDate: parsed.data.ascentDate,
      // routeId kept for backward compatibility (see schema.ts note): mirrors
      // the first tagged route, or "" when none was selected.
      routeId: parsed.data.routeIds[0] ?? "",
      routeIds: parsed.data.routeIds.length ? parsed.data.routeIds : null,
      category: parsed.data.category,
      comment: parsed.data.comment,
      contactInfo: parsed.data.contactInfo,
      contactId,
      ...values,
      status: "pending",
    }), consentInsert("muro", id)])
    after(() => sendPostCreatedNotifications({
      type: "muro",
      authorName: parsed.data.authorName,
      contactInfo: parsed.data.contactInfo,
      comment: parsed.data.comment,
      locale: parsed.data.locale,
      category: parsed.data.category,
      urgencyLevel: values.urgencyLevel,
      rating: parsed.data.category === CATEGORY_REQUIRES_RATING ? values.rating : null,
      routeIds: parsed.data.routeIds,
      mediaUrls: values.mediaUrls,
      socialMediaUrl: values.socialMediaUrl,
    }))
    return { ok: true }
  } catch (error) {
    console.error("[muro] submitClimbPostAction failed:", error)
    return { ok: false, error: "Error al guardar" }
  }
}

// ── Moderation (administrador / staff only) ──────────────────────────────────

export async function updatePostStatusAction(
  id: string,
  status: PostStatus
): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!isValidModeration(id, status)) return { ok: false }

  try {
    await db.update(climbPost).set({ status }).where(eq(climbPost.id, id))
    updateTag(PUBLIC_REVIEWS_TAG)
    return { ok: true }
  } catch (error) {
    console.error("[muro] updatePostStatusAction failed:", error)
    return { ok: false }
  }
}

export async function deletePostAction(id: string): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!postIdSchema.safeParse(id).success) return { ok: false }

  try {
    await db.delete(climbPost).where(eq(climbPost.id, id))
    updateTag(PUBLIC_REVIEWS_TAG)
    return { ok: true }
  } catch (error) {
    console.error("[muro] deletePostAction failed:", error)
    return { ok: false }
  }
}
