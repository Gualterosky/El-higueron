import { and, eq, ne, or } from "drizzle-orm"
import { z } from "zod"
import { isPhoneAccountEmail, phoneAccountEmail } from "@/lib/auth/phone-account"
import { normalizeEmail, normalizePhone } from "@/lib/contacts/normalize"
import type { db as appDb } from "@/lib/db"
import { user } from "@/lib/db/schema"

/**
 * Changes the name, email and phone of one account. No permissions are checked
 * here: the Server Action in profile-actions.ts does it. Not a Server Action on
 * purpose.
 *
 * A new email needs a code before it is saved: with a typing mistake the person
 * could not sign in again. A new phone does not come through here from the form:
 * profile-actions.ts saves it only when WhatsApp proves it (phone-verification.ts).
 * Called directly with a new phone, it is saved as not verified and NOT linked to
 * existing contacts.
 */

type Deps = { db: Pick<typeof appDb, "select" | "update"> }

const profileSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().max(200),
  phone: z.string().trim().max(40),
})

export type ProfileInput = z.infer<typeof profileSchema>

export type ProfileError =
  | "invalid_name"
  | "invalid_email"
  | "invalid_phone"
  | "contact_required"
  | "email_taken"
  | "phone_taken"
  | "code_required"

export type ProfileValues = { name: string; email: string | null; phone: string | null }

/** Cleans what the person typed, or says what is wrong with it. */
export function parseProfile(
  input: unknown,
): { ok: true; values: ProfileValues } | { ok: false; error: ProfileError } {
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]
    const error =
      field === "email" ? "invalid_email" : field === "phone" ? "invalid_phone" : "invalid_name"
    return { ok: false, error }
  }

  const { name, email: rawEmail, phone: rawPhone } = parsed.data
  const email = rawEmail ? normalizeEmail(rawEmail) : null
  if (rawEmail && (!email || isPhoneAccountEmail(email))) return { ok: false, error: "invalid_email" }

  const phone = rawPhone ? normalizePhone(rawPhone) : null
  if (rawPhone && !phone) return { ok: false, error: "invalid_phone" }

  // People sign in with one of them: without both, the account is lost.
  if (!email && !phone) return { ok: false, error: "contact_required" }

  return { ok: true, values: { name, email, phone } }
}

/** Postgres "unique_violation", also when Drizzle wraps it. */
function violatedConstraint(error: unknown): string | null {
  let current: unknown = error
  for (let depth = 0; current instanceof Error && depth < 4; depth += 1) {
    const { code, constraint } = current as { code?: unknown; constraint?: unknown }
    if (code === "23505") return typeof constraint === "string" ? constraint : ""
    current = current.cause
  }
  return null
}

export async function updateProfile(
  { db }: Deps,
  userId: string,
  values: ProfileValues,
  /** The email proved with a code right now, if any. */
  verifiedEmail?: string,
): Promise<ProfileError | null> {
  const { name, phone } = values
  // Better Auth needs an email: without one, use the technical one of that phone.
  const email = values.email ?? phoneAccountEmail((phone ?? "").replace(/\D/g, ""))

  const [current] = await db
    .select({
      email: user.email,
      phone: user.phoneNumber,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneNumberVerified,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)
  if (!current) throw new Error("The account of the open session does not exist.")

  const others = await db
    .select({ email: user.email, phone: user.phoneNumber })
    .from(user)
    .where(
      and(
        ne(user.id, userId),
        phone ? or(eq(user.email, email), eq(user.phoneNumber, phone)) : eq(user.email, email),
      ),
    )
  if (phone && others.some((other) => other.phone === phone)) return "phone_taken"
  if (others.length > 0) return values.email ? "email_taken" : "phone_taken"

  const isNewEmail = values.email !== null && values.email !== current.email
  if (isNewEmail && values.email !== verifiedEmail) return "code_required"

  try {
    await db
      .update(user)
      .set({
        name,
        email,
        phoneNumber: phone,
        // A new phone, or the technical email, has not been verified by anybody.
        emailVerified: email === current.email ? current.emailVerified : isNewEmail,
        phoneNumberVerified: phone === current.phone && current.phoneVerified,
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId))
  } catch (error) {
    // Someone else took it between the check and the update.
    const constraint = violatedConstraint(error)
    if (constraint === null) throw error
    return constraint.includes("phone") || !values.email ? "phone_taken" : "email_taken"
  }
  return null
}
