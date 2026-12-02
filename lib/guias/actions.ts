"use server"

import { randomUUID } from "crypto"
import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { eq, inArray, max } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/lib/db"
import { guide, guideLink } from "@/lib/db/schema"
import { getModeratorSession } from "@/lib/auth/guards"
import { uploadImageFromForm, type UploadImageResult } from "@/lib/storage/upload-image"
import { deleteImageIfUnused } from "@/lib/storage/unused-images"
import { boundedArray } from "@/lib/validation"
import { GUIDE_LINK_ICONS, MAX_GUIDE_LINKS, normalizeGuideLinkUrl } from "@/lib/guias/types"

/**
 * Server actions for the "Guías Profesionales" section (added 2026-11).
 * Every mutation verifies getModeratorSession() (admin + staff) — see
 * system_architecture.md section 4.
 */

// ── Image upload ──────────────────────────────────────────────────────────────

export async function uploadGuideLogoAction(
  formData: FormData,
): Promise<UploadImageResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }
  return uploadImageFromForm(formData, { prefix: "Guias", fallbackName: "guia" })
}

// ── CRUD + reorder ────────────────────────────────────────────────────────────

type GuideActionError = "unauthorized" | "validation" | "not_found" | "failed"

export type GuideActionResult =
  | { ok: true; id: string }
  | { ok: false; error: GuideActionError }

export type GuideSimpleResult = { ok: true } | { ok: false; error: GuideActionError }

const linkSchema = z.object({
  label: z.string().trim().min(1).max(40),
  url: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .transform(normalizeGuideLinkUrl)
    .refine((value) => {
      if (/\s/.test(value)) return false
      if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value)) return true
      if (/^tel:\+?\d{6,}$/i.test(value)) return true
      if (!/^https?:\/\//i.test(value)) return false
      try {
        return Boolean(new URL(value).hostname.includes("."))
      } catch {
        return false
      }
    }, "invalid_url"),
  icon: z.enum(GUIDE_LINK_ICONS).default("web"),
})

const guideSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .refine((value) => value.replace(/\D/g, "").length >= 6, "invalid_phone"),
  logoUrl: z.string().trim().max(500).optional().nullable(),
  links: boundedArray(linkSchema, MAX_GUIDE_LINKS).default([]),
})

export type GuideInput = z.infer<typeof guideSchema>

function revalidateGuidesPaths() {
  revalidatePath("/", "layout")
}

/** INSERT multi-fila de los botones extra (vacío si no hay). El driver neon-http
 *  no soporta `db.transaction()`; la atomicidad se logra con `db.batch()`. */
function linkInserts(guideId: string, links: GuideInput["links"]) {
  if (links.length === 0) return []
  return [
    db.insert(guideLink).values(
      links.map((link, index) => ({
        id: randomUUID(),
        guideId,
        label: link.label,
        url: link.url,
        icon: link.icon,
        position: index,
      })),
    ),
  ]
}

export async function createGuideAction(input: GuideInput): Promise<GuideActionResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  const parsed = guideSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const data = parsed.data

  try {
    const id = randomUUID()
    const [row] = await db.select({ value: max(guide.position) }).from(guide)
    const position = (row?.value ?? 0) + 1

    await db.batch([
      db.insert(guide).values({
        id,
        name: data.name,
        logoUrl: data.logoUrl || null,
        phone: data.phone,
        position,
      }),
      ...linkInserts(id, data.links),
    ])

    revalidateGuidesPaths()
    return { ok: true, id }
  } catch (error) {
    console.error("[guias] createGuideAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function updateGuideAction(
  id: string,
  input: GuideInput,
): Promise<GuideSimpleResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  const parsed = guideSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const data = parsed.data

  try {
    const [existing] = await db
      .select({ logoUrl: guide.logoUrl })
      .from(guide)
      .where(eq(guide.id, id))
    if (!existing) return { ok: false, error: "not_found" }

    await db.batch([
      db
        .update(guide)
        .set({
          name: data.name,
          logoUrl: data.logoUrl || null,
          phone: data.phone,
          updatedAt: new Date(),
        })
        .where(eq(guide.id, id)),
      db.delete(guideLink).where(eq(guideLink.guideId, id)),
      ...linkInserts(id, data.links),
    ])

    revalidateGuidesPaths()
    if (existing.logoUrl !== (data.logoUrl || null)) {
      after(() => deleteImageIfUnused(existing.logoUrl))
    }
    return { ok: true }
  } catch (error) {
    console.error("[guias] updateGuideAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function deleteGuideAction(id: string): Promise<GuideSimpleResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  try {
    const [deleted] = await db
      .delete(guide)
      .where(eq(guide.id, id))
      .returning({ logoUrl: guide.logoUrl })
    if (!deleted) return { ok: false, error: "not_found" }

    revalidateGuidesPaths()
    after(() => deleteImageIfUnused(deleted.logoUrl))
    return { ok: true }
  } catch (error) {
    console.error("[guias] deleteGuideAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function reorderGuidesAction(orderedIds: string[]): Promise<GuideSimpleResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }

  if (!Array.isArray(orderedIds) || orderedIds.length === 0 || orderedIds.length > 500) {
    return { ok: false, error: "validation" }
  }
  const ids = orderedIds.map((value) => String(value))
  if (new Set(ids).size !== ids.length) return { ok: false, error: "validation" }

  try {
    const existing = await db.select({ id: guide.id }).from(guide).where(inArray(guide.id, ids))
    const existingIds = new Set(existing.map((row) => row.id))
    if (ids.some((id) => !existingIds.has(id))) return { ok: false, error: "not_found" }

    const [first, ...rest] = ids.map((guideId, index) =>
      db
        .update(guide)
        .set({ position: index, updatedAt: new Date() })
        .where(eq(guide.id, guideId)),
    )
    await db.batch([first, ...rest])

    revalidateGuidesPaths()
    return { ok: true }
  } catch (error) {
    console.error("[guias] reorderGuidesAction failed:", error)
    return { ok: false, error: "failed" }
  }
}