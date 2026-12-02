import "server-only"
import { MAX_IMAGE_BYTES } from "@/lib/storage/image-limits"
import { isR2Configured, missingR2EnvVars, uploadToR2 } from "@/lib/storage/r2"

const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
}

export type UploadImageResult =
  | { ok: true; url: string }
  | {
      ok: false
      error:
        | "unauthorized"
        | "missing_file"
        | "invalid_type"
        | "too_large"
        | "not_configured"
        | "failed"
      message?: string
    }

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60)
}

/**
 * Validates the `file` field and stores it in R2 under `prefix`. Callers MUST
 * check the session first (see lib/equipos/actions.ts, lib/guias/actions.ts,
 * lib/announcement/actions.ts).
 */
export async function uploadImageFromForm(
  formData: FormData,
  options: { prefix: string; fallbackName: string; allowGif?: boolean },
): Promise<UploadImageResult> {
  if (!isR2Configured()) {
    const message = `Faltan variables de entorno: ${missingR2EnvVars().join(", ")}`
    console.error(`[${options.prefix}] upload:`, message)
    return { ok: false, error: "not_configured", message }
  }

  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "missing_file" }

  const extension = IMAGE_EXTENSIONS[file.type]
  if (!extension || (extension === "gif" && !options.allowGif)) {
    return { ok: false, error: "invalid_type" }
  }
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "too_large" }

  const baseName = slugify(file.name.replace(/\.[^.]+$/, "")) || options.fallbackName

  try {
    const buffer = Buffer.from(await file.arrayBuffer())
    const key = `${options.prefix}/${baseName}-${Date.now()}.${extension}`
    return { ok: true, url: await uploadToR2(key, buffer, file.type) }
  } catch (error) {
    console.error(`[${options.prefix}] upload failed:`, error)
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, error: "failed", message }
  }
}
