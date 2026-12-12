import { createHash } from "node:crypto"

/**
 * Signed uploads to Cloudinary. The browser sends the file straight to Cloudinary, so
 * without a signature anybody who reads the preset name in the page could fill the account
 * with files. The server signs each upload (a few seconds of validity, only the formats
 * the forms accept) after rate limiting it; the preset must be set to "Signed" in Cloudinary.
 * Pure: the Server Action is in upload-actions.ts.
 */

/** What the forms accept (components/muro/media-uploader.tsx). */
export const UPLOAD_ALLOWED_FORMATS = "jpg,jpeg,png,webp,mp4,mov"

/** Every signed upload carries the tag of its day: files that no post ever used are found by it
 *  (lib/media/orphan-cleanup.ts). */
export const UNPUBLISHED_TAG_PREFIX = "sin-publicar-"

export function unpublishedTag(date: Date): string {
  return `${UNPUBLISHED_TAG_PREFIX}${date.toISOString().slice(0, 10)}`
}

/** Cloudinary rejects a signature older than 1 hour; it is not reused anyway. */
export type SignedUpload = {
  cloudName: string
  apiKey: string
  timestamp: number
  signature: string
  uploadPreset: string
  allowedFormats: string
  tags: string
}

/** Cloudinary: the parameters sorted by name as `a=1&b=2`, plus the secret, in SHA-1. */
export function signUploadParams(params: Record<string, string | number>, apiSecret: string): string {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&")
  return createHash("sha1").update(`${text}${apiSecret}`).digest("hex")
}

/** Null when the account is not set up for signing: the form then uploads as before. */
export function buildSignedUpload(
  env: NodeJS.ProcessEnv,
  now = Date.now(),
): SignedUpload | null {
  const cloudName = env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
  const uploadPreset = env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim()
  const apiKey = env.CLOUDINARY_API_KEY?.trim()
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim()
  if (!cloudName || !uploadPreset || !apiKey || !apiSecret) return null
  const timestamp = Math.floor(now / 1000)
  const allowedFormats = UPLOAD_ALLOWED_FORMATS
  const tags = unpublishedTag(new Date(now))
  const signature = signUploadParams(
    { allowed_formats: allowedFormats, tags, timestamp, upload_preset: uploadPreset },
    apiSecret,
  )
  return { cloudName, apiKey, timestamp, signature, uploadPreset, allowedFormats, tags }
}
