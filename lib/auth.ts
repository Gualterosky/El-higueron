import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { admin, phoneNumber } from "better-auth/plugins"
import { db } from "@/lib/db"
import * as schema from "@/lib/db/schema"
import { hashRateLimitKey } from "@/lib/rate-limit/rules"
import { consumeRateLimit } from "@/lib/rate-limit/store"

const baseURL =
  process.env.BETTER_AUTH_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")

/**
 * Better Auth instance.
 * Requires BETTER_AUTH_SECRET (+ DATABASE_URL) in every deployed environment.
 */
export const auth = betterAuth({
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [
    "https://elhigueron.xyz",
    "https://www.elhigueron.xyz",
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    "http://localhost:3000",
  ],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    // Allows default seed password "Mbs2024"; forced change requires 8+ chars.
    minPasswordLength: 7,
  },
  // Login attempts per IP, counted in Neon: the default in-memory counter is not
  // shared between serverless instances. Enabled only in production (default).
  rateLimit: {
    customRules: {
      "/get-session": false,
      "/sign-in/*": { window: 10 * 60, max: 20 },
    },
    customStorage: {
      get: async () => null,
      set: async () => {},
      consume: async (key, rule) => {
        try {
          return await consumeRateLimit([{ key: hashRateLimitKey(`auth:${key}`), max: rule.max, seconds: rule.window }])
        } catch (error) {
          console.error("[rate-limit] auth check failed, allowing the request:", error)
          return { allowed: true, retryAfter: null }
        }
      },
    },
  },
  user: {
    additionalFields: {
      role: {
        type: ["administrador", "staff", "visitante"],
        required: true,
        defaultValue: "visitante",
        input: false,
      },
      mustChangePassword: {
        type: "boolean",
        required: true,
        defaultValue: false,
        input: false,
      },
    },
  },
  plugins: [
    // Without this, the plugin stores new sign-ups with its own role "user".
    admin({ defaultRole: "visitante" }),
    phoneNumber({
      // Verification/SMS provider is not configured yet. The plugin is enabled
      // so users can sign in with phone+password once their phone number is set.
      // TODO: replace this stub with a real SMS/WhatsApp provider.
      sendOTP: async ({ phoneNumber, code }) => {
        console.warn("[phoneNumber] OTP not sent (no provider configured):", { phoneNumber, code })
      },
      phoneNumberValidator: async (phoneNumber) => /^\+\d{7,15}$/.test(phoneNumber),
    }),
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session
