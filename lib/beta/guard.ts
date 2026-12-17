import { refresh } from "next/cache"
import { getAdminSession } from "@/lib/auth/guards"

/** What every action of the Beta ideas answers (system_architecture.md, section 45). */
export type BetaIdeaError = "unauthorized" | "validation" | "not_found" | "conflict" | "failed"
export type Plain = Record<never, never>
export type BetaIdeaResult<T = Plain> = ({ ok: true } & T) | { ok: false; error: BetaIdeaError }

export const invalid = { ok: false, error: "validation" } as const

/**
 * Runs `work` only for an administrator, refreshes the page when it worked and turns a crash into
 * a "failed" answer. Every action of the Beta ideas goes through here.
 */
export async function guarded<T = Plain>(work: (userId: string) => Promise<BetaIdeaResult<T>>): Promise<BetaIdeaResult<T>> {
  const session = await getAdminSession()
  if (!session) return { ok: false, error: "unauthorized" }
  try {
    const result = await work(session.user.id)
    if (result.ok) refresh()
    return result
  } catch (error) {
    console.error("[beta-ideas]", error)
    return { ok: false, error: "failed" }
  }
}
