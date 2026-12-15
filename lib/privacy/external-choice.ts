import { COOKIE_POLICY_VERSION } from "@/lib/privacy/policy"

/** What a visitor decided about maps, forms and posts of third parties. */
export type ExternalChoice = "allowed" | "rejected"

const DAY = 24 * 60 * 60 * 1000
/** The notice asks again after this time (LegalPages.cookies says it: change both). */
export const CHOICE_MAX_AGE_DAYS = 365

export function serializeChoice(choice: ExternalChoice, now = Date.now()): string {
  return JSON.stringify({ choice, savedAt: now, policy: COOKIE_POLICY_VERSION })
}

/**
 * The saved choice, or null when the notice must ask: nothing saved, older than a year, made
 * under another cookie policy, or in the format used until 2026-12-15 (just "allowed" or
 * "rejected", without a date).
 */
export function parseChoice(saved: string | null, now = Date.now()): ExternalChoice | null {
  if (!saved) return null
  try {
    const data = JSON.parse(saved) as { choice?: unknown; savedAt?: unknown; policy?: unknown } | null
    if (data?.choice !== "allowed" && data?.choice !== "rejected") return null
    if (data.policy !== COOKIE_POLICY_VERSION || typeof data.savedAt !== "number") return null
    const age = now - data.savedAt
    // A date in the future (wrong clock) would never expire; one day covers small corrections.
    return age > -DAY && age < CHOICE_MAX_AGE_DAYS * DAY ? data.choice : null
  } catch {
    return null
  }
}
