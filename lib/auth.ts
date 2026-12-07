import { createAuth } from "@/lib/auth/create-auth"
import { googleCredentialsFrom } from "@/lib/auth/google-sign-in"
import { db } from "@/lib/db"
import { consumeRateLimit } from "@/lib/rate-limit/store"

const baseURL =
  process.env.BETTER_AUTH_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")

/**
 * Better Auth instance.
 * Requires BETTER_AUTH_SECRET (+ DATABASE_URL) in every deployed environment.
 */
export const auth = createAuth({
  db,
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [
    "https://elhigueron.xyz",
    "https://www.elhigueron.xyz",
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    // Only on this computer: a page on a visitor's localhost is not ours.
    ...(process.env.VERCEL ? [] : ["http://localhost:3000"]),
  ],
  consumeRateLimit,
  // Sign-in with Google (section 34). Without both variables there is no button.
  google: googleCredentialsFrom(process.env),
  onAccountReopened: async (userId, locale) => {
    // Loaded here: scripts also use this file and cannot load "server-only".
    const { getNoticeEmail, sendSecurityNotice } = await import("@/lib/auth/security-notice")
    sendSecurityNotice(await getNoticeEmail(userId), "account_reopened", locale)
  },
})

export type Session = typeof auth.$Infer.Session
