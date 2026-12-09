import { randomUUID } from "node:crypto"
import { sql } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { contact } from "@/lib/db/schema"

type Deps = { db: Pick<typeof appDb, "insert"> }

/**
 * Gives the contact of a PROVEN email to its owner, with all its bookings and
 * posts, even if another account had taken it. Creates it when it does not exist,
 * so the next bookings with that email also appear in the account.
 *
 * Call it only after a correct code (lib/auth/email-verification.ts). Never throws:
 * the account already works, and only the link would be missing.
 */
export async function claimVerifiedEmail(
  { db }: Deps,
  input: { userId: string; email: string; name: string },
): Promise<void> {
  const now = new Date()
  try {
    await db
      .insert(contact)
      .values({
        id: randomUUID(),
        email: input.email,
        name: input.name,
        userId: input.userId,
        emailVerified: true,
        source: "registro",
        firstSeenAt: now,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: contact.email,
        set: {
          userId: input.userId,
          emailVerified: true,
          name: sql`coalesce(${contact.name}, excluded.name)`,
          updatedAt: now,
        },
      })
  } catch (error) {
    console.error("[contacts] claimVerifiedEmail failed:", error)
  }
}

/**
 * Same as claimVerifiedEmail, for a phone that WhatsApp proved
 * (lib/auth/phone-verification.ts). Never throws.
 */
export async function claimVerifiedPhone(
  { db }: Deps,
  input: { userId: string; phone: string; name: string },
): Promise<void> {
  const now = new Date()
  try {
    await db
      .insert(contact)
      .values({
        id: randomUUID(),
        phone: input.phone,
        name: input.name,
        userId: input.userId,
        phoneVerified: true,
        source: "registro",
        firstSeenAt: now,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: contact.phone,
        set: {
          userId: input.userId,
          phoneVerified: true,
          name: sql`coalesce(${contact.name}, excluded.name)`,
          updatedAt: now,
        },
      })
  } catch (error) {
    console.error("[contacts] claimVerifiedPhone failed:", error)
  }
}
