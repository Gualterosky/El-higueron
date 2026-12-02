"use server"

import { getModeratorSession } from "@/lib/auth/guards"
import { uploadImageFromForm, type UploadImageResult } from "@/lib/storage/upload-image"

/** Equipment photos live in the "Equipos/" prefix of the R2 media bucket, square (1:1) by design. */
export async function uploadEquipmentImageAction(
  formData: FormData,
): Promise<UploadImageResult> {
  if (!(await getModeratorSession())) return { ok: false, error: "unauthorized" }
  return uploadImageFromForm(formData, { prefix: "Equipos", fallbackName: "equipo" })
}
