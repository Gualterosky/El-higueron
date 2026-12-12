"use server"

import { revalidatePath } from "next/cache"
import { getAdminSession } from "@/lib/auth/guards"
import { markSecurityAlertsRead } from "@/lib/auth/security-alerts"
import { db } from "@/lib/db"

type Result = { ok: true } | { ok: false; error: "unauthorized" | "validation" | "failed" }

/** Only administrators see the alerts: `id` marks one as seen, no `id` marks all of them. */
export async function markSecurityAlertsReadAction(id?: string): Promise<Result> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  if (id !== undefined && (typeof id !== "string" || id.length === 0 || id.length > 64)) {
    return { ok: false, error: "validation" }
  }
  try {
    await markSecurityAlertsRead(db, id)
    revalidatePath("/[locale]/admin", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[security-alerts] mark as read failed:", error)
    return { ok: false, error: "failed" }
  }
}
