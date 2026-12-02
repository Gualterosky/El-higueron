import { createAuth } from "@/lib/auth/create-auth"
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
})

export type Session = typeof auth.$Infer.Session
