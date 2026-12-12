"use server"

import { getAdminSession } from "@/lib/auth/guards"
import {
  saveAnnouncement,
  setAnnouncementEnabled,
} from "@/lib/announcement/queries"
import {
  isAnnouncementFrequency,
  MAX_ANNOUNCEMENT_DELAY_SECONDS,
  type AnnouncementConfig,
} from "@/lib/announcement/types"
import { normalizeAnnouncementLink } from "@/lib/announcement/url"
import { getR2PublicUrl, listR2Objects } from "@/lib/storage/r2"
import { uploadImageFromForm, type UploadImageResult } from "@/lib/storage/upload-image"

export type SaveAnnouncementResult =
  | { ok: true; config: AnnouncementConfig }
  | { ok: false; error: "unauthorized" | "failed" | "invalid" | "invalid_cta_url" | "invalid_image_url" }

export type ToggleAnnouncementResult =
  | { ok: true; enabled: boolean }
  | { ok: false; error: "unauthorized" | "failed" }

export type ListMediaImagesResult =
  | { ok: true; images: string[] }
  | { ok: false; error: "unauthorized" | "failed" }

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return ""
  return value.trim().slice(0, maxLength)
}

function sanitizeIsoDate(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return ""
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString()
}

export async function saveAnnouncementAction(
  input: AnnouncementConfig,
): Promise<SaveAnnouncementResult> {
  if (!(await getAdminSession())) {
    return { ok: false, error: "unauthorized" }
  }

  if (!input || typeof input !== "object") {
    return { ok: false, error: "invalid" }
  }

  const frequency = isAnnouncementFrequency(String(input.frequency))
    ? input.frequency
    : "once"

  const delaySeconds = Number(input.delaySeconds)

  // A link that cannot be used is refused (and said so) instead of being saved broken.
  const ctaUrl = normalizeAnnouncementLink(input.ctaUrl, "button")
  if (ctaUrl === null) return { ok: false, error: "invalid_cta_url" }
  const imageUrl = normalizeAnnouncementLink(input.imageUrl, "image")
  if (imageUrl === null) return { ok: false, error: "invalid_image_url" }

  const config: AnnouncementConfig = {
    enabled: Boolean(input.enabled),
    titleEs: sanitizeText(input.titleEs, 120),
    titleEn: sanitizeText(input.titleEn, 120),
    subtitleEs: sanitizeText(input.subtitleEs, 180),
    subtitleEn: sanitizeText(input.subtitleEn, 180),
    bodyEs: sanitizeText(input.bodyEs, 1200),
    bodyEn: sanitizeText(input.bodyEn, 1200),
    ctaLabelEs: sanitizeText(input.ctaLabelEs, 60),
    ctaLabelEn: sanitizeText(input.ctaLabelEn, 60),
    ctaUrl,
    ctaNewTab: Boolean(input.ctaNewTab),
    imageUrl,
    imageAlt: sanitizeText(input.imageAlt, 160),
    startsAt: sanitizeIsoDate(input.startsAt),
    endsAt: sanitizeIsoDate(input.endsAt),
    frequency,
    delaySeconds: Number.isFinite(delaySeconds)
      ? Math.min(Math.max(Math.round(delaySeconds), 0), MAX_ANNOUNCEMENT_DELAY_SECONDS)
      : 0,
    version: 1,
  }

  try {
    const saved = await saveAnnouncement(config)
    return { ok: true, config: saved }
  } catch (error) {
    console.error("[announcement] saveAnnouncementAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function setAnnouncementEnabledAction(
  enabled: boolean,
): Promise<ToggleAnnouncementResult> {
  if (!(await getAdminSession())) {
    return { ok: false, error: "unauthorized" }
  }

  try {
    await setAnnouncementEnabled(enabled)
    return { ok: true, enabled }
  } catch (error) {
    console.error("[announcement] setAnnouncementEnabledAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

/** Announcement images live in the "Novedades/" prefix of the R2 media bucket. */
export async function uploadAnnouncementImageAction(
  formData: FormData,
): Promise<UploadImageResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  return uploadImageFromForm(formData, {
    prefix: "Novedades",
    fallbackName: "novedad",
    allowGif: true,
  })
}

/** Lists every image already stored in the R2 media bucket so the admin can reuse one. */
export async function listMediaImagesAction(): Promise<ListMediaImagesResult> {
  if (!(await getAdminSession())) {
    return { ok: false, error: "unauthorized" }
  }

  try {
    const keys = await listR2Objects("")
    const images = keys.map(getR2PublicUrl).sort((a, b) => a.localeCompare(b))
    return { ok: true, images }
  } catch (error) {
    console.error("[announcement] listMediaImagesAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
