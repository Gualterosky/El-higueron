import "server-only"
import { headers } from "next/headers"
import { getModeratorSession } from "@/lib/auth/guards"
import { contactEntries, getClientIp, ipEntries, type RateLimitScope } from "./rules"
import { consumeRateLimit } from "./store"

/**
 * True when this visitor must wait. Call it after validating the input and
 * before writing, emailing or paying for anything.
 *
 * - The IP is checked first: a blocked connection cannot use up the quota of
 *   the email it typed.
 * - Admin and staff are never blocked (they book for guests by phone), except
 *   with `includeTeam`, for what could be used to guess a password.
 * - If the database fails, the visitor is allowed: losing a real booking is
 *   worse than missing one check.
 */
export async function isRateLimited(
  scope: RateLimitScope,
  contacts: readonly (string | null | undefined)[] = [],
  { includeTeam = false }: { includeTeam?: boolean } = {},
): Promise<boolean> {
  try {
    const byIp = await consumeRateLimit(ipEntries(scope, getClientIp(await headers())))
    const blocked = !byIp.allowed || !(await consumeRateLimit(contactEntries(scope, contacts))).allowed
    if (!blocked || (!includeTeam && (await getModeratorSession()))) return false
    console.warn(`[rate-limit] blocked: ${scope}`)
    return true
  } catch (error) {
    console.error("[rate-limit] check failed, allowing the request:", error)
    return false
  }
}
