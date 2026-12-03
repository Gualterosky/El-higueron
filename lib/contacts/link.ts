import "server-only"
import { and, eq, isNull, or } from "drizzle-orm"
import { db } from "@/lib/db"
import { contact } from "@/lib/db/schema"
import { normalizePhone } from "./normalize"

/**
 * Links a new account to the contact with its phone.
 *
 * The phone is NOT verified: there is no SMS/WhatsApp provider yet and the owner
 * decided to leave it like this (system_architecture.md 24.13). Emails do not come
 * through here: see claim.ts.
 */
export async function linkPhoneContactToUser(userId: string, rawPhone: string): Promise<void> {
  const phone = normalizePhone(rawPhone)
  if (!phone) return
  try {
    await db
      .update(contact)
      .set({ userId, updatedAt: new Date() })
      .where(and(eq(contact.phone, phone), or(isNull(contact.userId), eq(contact.userId, userId))))
  } catch (error) {
    console.error("[contacts] linkPhoneContactToUser failed:", error)
  }
}
