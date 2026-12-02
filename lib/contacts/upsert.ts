import { randomUUID } from "crypto"
import { sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { contact } from "@/lib/db/schema"
import { normalizeContact } from "./normalize"
import type { ContactSource } from "./types"

type UpsertContactInput = {
  raw: string
  name?: string
  source: ContactSource
}

/**
 * Upsert a contact from any public form submission.
 * Returns the contact id or null when the raw string cannot be normalized.
 * Never throws — failures are logged and swallowed so the original submission
 * is never blocked.
 *
 * NOT a Server Action on purpose: "use server" would expose it as a public
 * endpoint. It has no `server-only` import either, because
 * scripts/backfill-contacts.ts runs it outside Next.js.
 */
export async function upsertContactFromSubmission(
  input: UpsertContactInput,
): Promise<string | null> {
  const normalized = normalizeContact(input.raw)
  if (!normalized) return null

  const { kind, value } = normalized
  const now = new Date()

  try {
    // One atomic statement: two simultaneous submissions from the same person
    // can no longer collide on the unique email/phone and lose the link.
    const [row] = await db
      .insert(contact)
      .values({
        id: randomUUID(),
        email: kind === "email" ? value : null,
        phone: kind === "phone" ? value : null,
        name: input.name?.trim() || null,
        source: input.source,
        firstSeenAt: now,
        lastSeenAt: now,
        submissionCount: 1,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: kind === "email" ? contact.email : contact.phone,
        set: {
          name: sql`coalesce(${contact.name}, excluded.name)`,
          lastSeenAt: now,
          submissionCount: sql`${contact.submissionCount} + 1`,
          updatedAt: now,
        },
      })
      .returning({ id: contact.id })
    return row?.id ?? null
  } catch (error) {
    console.error("[contacts] upsertContactFromSubmission failed:", error)
    return null
  }
}
