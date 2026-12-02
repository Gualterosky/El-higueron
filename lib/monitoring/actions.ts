"use server"

import { revalidatePath } from "next/cache"
import { getAdminSession } from "@/lib/auth/guards"
import { deleteResolvedErrorEvents, resolveErrorEvent } from "./store"

type Result = { ok: true } | { ok: false; error: "unauthorized" | "validation" | "failed" }

export async function resolveErrorEventAction(fingerprint: string): Promise<Result> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  if (typeof fingerprint !== "string" || !/^[0-9a-f]{32}$/.test(fingerprint)) {
    return { ok: false, error: "validation" }
  }
  try {
    await resolveErrorEvent(fingerprint)
    revalidatePath("/[locale]/admin/errores", "page")
    return { ok: true }
  } catch (error) {
    console.error("[monitoring] resolveErrorEventAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function deleteResolvedErrorEventsAction(): Promise<Result> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  try {
    await deleteResolvedErrorEvents()
    revalidatePath("/[locale]/admin/errores", "page")
    return { ok: true }
  } catch (error) {
    console.error("[monitoring] deleteResolvedErrorEventsAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
