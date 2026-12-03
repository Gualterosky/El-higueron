"use server"

import { getAuthorizedSession } from "@/lib/auth/guards"
import { parseProfile, updateProfile, type ProfileError, type ProfileInput } from "@/lib/auth/profile"
import { ROLES } from "@/lib/auth/roles"
import { db } from "@/lib/db"
import { isRateLimited } from "@/lib/rate-limit/guard"

export type UpdateProfileResult =
  | { ok: true }
  | { ok: false; error: ProfileError | "unauthorized" | "rate_limited" | "failed" }

/** Everyone changes only their own account: the id comes from the session. */
export async function updateMyProfileAction(input: ProfileInput): Promise<UpdateProfileResult> {
  const session = await getAuthorizedSession(ROLES)
  if (!session) return { ok: false, error: "unauthorized" }

  const parsed = parseProfile(input)
  if (!parsed.ok) return parsed

  if (await isRateLimited("perfil", [session.user.email])) {
    return { ok: false, error: "rate_limited" }
  }

  try {
    const error = await updateProfile({ db }, session.user.id, parsed.values)
    return error ? { ok: false, error } : { ok: true }
  } catch (error) {
    console.error("[profile] updateMyProfileAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
