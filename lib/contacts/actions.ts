"use server"

import { eq } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { getAdminSession } from "@/lib/auth/guards"
import { db } from "@/lib/db"
import { contact } from "@/lib/db/schema"

/** Contacts are PII: the directory is admin-only (system_architecture.md 12.6). */
export async function deleteContactAction(id: string): Promise<{ ok: boolean }> {
  const session = await getAdminSession()
  if (!session || typeof id !== "string" || id.length > 100) return { ok: false }

  try {
    await db.delete(contact).where(eq(contact.id, id))
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    console.error("[contacts] deleteContactAction failed:", error)
    return { ok: false }
  }
}
