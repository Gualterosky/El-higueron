"use server"

import { isRateLimited } from "@/lib/rate-limit/guard"
import { buildSignedUpload, type SignedUpload } from "@/lib/media/upload-signature"

export type SignUploadResult =
  | { ok: true; upload: SignedUpload | null }
  | { ok: false; error: "rate_limited" | "failed" }

/**
 * Signs one upload of the photo/video uploader of the forms. `upload: null` means that the
 * server has no Cloudinary key and secret: the uploader then sends the file without a
 * signature, as before (it only works while the preset is "Unsigned").
 */
export async function signMediaUploadAction(): Promise<SignUploadResult> {
  try {
    if (await isRateLimited("subida_media")) return { ok: false, error: "rate_limited" }
    return { ok: true, upload: buildSignedUpload(process.env) }
  } catch (error) {
    console.error("[media] the upload could not be signed:", error)
    return { ok: false, error: "failed" }
  }
}
