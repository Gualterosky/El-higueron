"use server"

import { eq } from "drizzle-orm"
import { updateTag } from "next/cache"
import { PUBLIC_REVIEWS_TAG } from "@/lib/reviews/aggregate"
import { after } from "next/server"
import { z } from "zod"
import { getModeratorSession } from "@/lib/auth/guards"
import { db } from "@/lib/db"
import { equipmentPost } from "@/lib/db/schema"
import { upsertContactFromSubmission } from "@/lib/contacts/upsert"
import { sendPostCreatedNotifications } from "@/lib/email/post-notifications"
import { consentInsert } from "@/lib/privacy/consent"
import { isRateLimited } from "@/lib/rate-limit/guard"
import { isValidModeration, postIdSchema, type PostStatus } from "@/lib/posts/shared"

/**
 * Comments about the equipment rental section: simplified compared to
 * muro/camping/boulder posts (no visit date, category, urgency or media),
 * see lib/db/schema.ts::equipmentPost.
 */
const submitSchema = z.object({
  authorName: z.string().trim().min(2).max(100),
  comment: z.string().trim().min(5).max(2000),
  contactInfo: z.string().trim().min(3).max(200),
  rating: z.number().int().min(1).max(5),
  locale: z.enum(["es", "en"]).optional(),
  privacyConsent: z.boolean().refine(Boolean),
})

export type EquipmentPostInput = z.infer<typeof submitSchema>

export async function submitEquipmentPostAction(
  data: EquipmentPostInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = submitSchema.safeParse(data)
  if (!parsed.success) return { ok: false, error: "Datos inválidos" }
  if (await isRateLimited("publicacion", [parsed.data.contactInfo])) return { ok: false, error: "rate_limited" }

  try {
    const contactId = await upsertContactFromSubmission({
      raw: parsed.data.contactInfo,
      name: parsed.data.authorName,
      source: "equipos",
    })

    const id = crypto.randomUUID()
    await db.batch([db.insert(equipmentPost).values({
      id,
      authorName: parsed.data.authorName,
      comment: parsed.data.comment,
      contactInfo: parsed.data.contactInfo,
      contactId,
      rating: parsed.data.rating,
      status: "pending",
    }), consentInsert("equipos", id)])
    after(() => sendPostCreatedNotifications({
      type: "equipos",
      authorName: parsed.data.authorName,
      contactInfo: parsed.data.contactInfo,
      comment: parsed.data.comment,
      locale: parsed.data.locale,
      rating: parsed.data.rating,
    }))
    return { ok: true }
  } catch (error) {
    console.error("[equipos] submitEquipmentPostAction failed:", error)
    return { ok: false, error: "Error al guardar" }
  }
}

// ── Moderation (administrador / staff only) ──────────────────────────────────

export async function updateEquipmentPostStatusAction(
  id: string,
  status: PostStatus
): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!isValidModeration(id, status)) return { ok: false }

  try {
    await db.update(equipmentPost).set({ status }).where(eq(equipmentPost.id, id))
    updateTag(PUBLIC_REVIEWS_TAG)
    return { ok: true }
  } catch (error) {
    console.error("[equipos] updateEquipmentPostStatusAction failed:", error)
    return { ok: false }
  }
}

export async function deleteEquipmentPostAction(id: string): Promise<{ ok: boolean }> {
  if (!(await getModeratorSession())) return { ok: false }
  if (!postIdSchema.safeParse(id).success) return { ok: false }

  try {
    await db.delete(equipmentPost).where(eq(equipmentPost.id, id))
    updateTag(PUBLIC_REVIEWS_TAG)
    return { ok: true }
  } catch (error) {
    console.error("[equipos] deleteEquipmentPostAction failed:", error)
    return { ok: false }
  }
}
