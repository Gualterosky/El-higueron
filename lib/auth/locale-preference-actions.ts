"use server"

import { eq } from "drizzle-orm"
import { routing, type Locale } from "@/i18n/routing"
import { getSession } from "@/lib/auth/session"
import { db } from "@/lib/db"
import { userPreference } from "@/lib/db/schema"
import { isRateLimited } from "@/lib/rate-limit/guard"

/**
 * The language of an account (system_architecture.md 38). Anyone signed in can read and change
 * their own; nothing else is stored. If the table is missing (migration not applied) both
 * actions answer without a language and the site keeps using the cookie, as before.
 */

export type LocalePreferenceResult =
  | { ok: true; locale: Locale | null }
  | { ok: false; error: "unauthorized" | "rate_limited" | "failed" }

function toLocale(value: unknown): Locale | null {
  return typeof value === "string" && (routing.locales as readonly string[]).includes(value)
    ? (value as Locale)
    : null
}

/** The language saved in the account of whoever is signed in (null: none yet). */
export async function getLocalePreferenceAction(): Promise<LocalePreferenceResult> {
  try {
    const session = await getSession()
    if (!session) return { ok: false, error: "unauthorized" }
    const [row] = await db
      .select({ locale: userPreference.locale })
      .from(userPreference)
      .where(eq(userPreference.userId, session.user.id))
      .limit(1)
    return { ok: true, locale: toLocale(row?.locale) }
  } catch (error) {
    console.error("[locale] the saved language could not be read:", error)
    return { ok: false, error: "failed" }
  }
}

/** Saves the language that the person just chose (or the one of this device the first time). */
export async function saveLocalePreferenceAction(locale: string): Promise<LocalePreferenceResult> {
  const valid = toLocale(locale)
  if (!valid) return { ok: false, error: "failed" }
  try {
    const session = await getSession()
    if (!session) return { ok: false, error: "unauthorized" }
    if (await isRateLimited("preferencia_idioma")) return { ok: false, error: "rate_limited" }
    const now = new Date()
    await db
      .insert(userPreference)
      .values({ userId: session.user.id, locale: valid, updatedAt: now })
      .onConflictDoUpdate({ target: userPreference.userId, set: { locale: valid, updatedAt: now } })
    return { ok: true, locale: valid }
  } catch (error) {
    console.error("[locale] the language could not be saved:", error)
    return { ok: false, error: "failed" }
  }
}
