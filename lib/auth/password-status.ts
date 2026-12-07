import "server-only"
import { hasPassword } from "@/lib/auth/google-sign-in"
import { db } from "@/lib/db"

/**
 * False for accounts opened with Google that never created a password (section 34).
 * If the lookup fails it answers true: the usual screens are shown and the actions
 * check the password anyway.
 */
export function accountHasPassword(userId: string): Promise<boolean> {
  return hasPassword({ db }, userId).catch((error: unknown) => {
    console.error("[auth] hasPassword failed:", error)
    return true
  })
}
