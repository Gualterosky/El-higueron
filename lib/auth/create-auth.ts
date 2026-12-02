import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { admin, phoneNumber } from "better-auth/plugins"
import * as schema from "@/lib/db/schema"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { hashRateLimitKey, type RateLimitEntry } from "@/lib/rate-limit/rules"

/**
 * Better Auth endpoints that this site does not use. They answer 404 over HTTP;
 * `auth.api.*` calls made by the server keep working.
 * - Phone codes: nothing sends them yet, and a correct code would open a session
 *   without the password.
 * - Sign-up: only the registration form, which records the privacy consent.
 * - Admin: user management goes through lib/auth/user-actions.ts.
 */
export const DISABLED_AUTH_PATHS = [
  "/sign-up/email",
  "/sign-in/social",
  "/link-social",
  "/unlink-account",
  "/phone-number/send-otp",
  "/phone-number/verify",
  "/phone-number/request-password-reset",
  "/phone-number/reset-password",
  "/request-password-reset",
  "/reset-password",
  "/change-email",
  "/delete-user",
  "/delete-user/callback",
  "/send-verification-email",
  "/verify-email",
  "/update-user",
  "/admin/ban-user",
  "/admin/create-user",
  "/admin/get-user",
  "/admin/has-permission",
  "/admin/impersonate-user",
  "/admin/list-user-sessions",
  "/admin/list-users",
  "/admin/remove-user",
  "/admin/revoke-user-session",
  "/admin/revoke-user-sessions",
  "/admin/set-role",
  "/admin/set-user-password",
  "/admin/stop-impersonating",
  "/admin/unban-user",
  "/admin/update-user",
]

type AuthDeps = {
  db: Parameters<typeof drizzleAdapter>[0]
  baseURL: string
  secret: string | undefined
  trustedOrigins: string[]
  consumeRateLimit: (
    entries: RateLimitEntry[],
  ) => Promise<{ allowed: boolean; retryAfter: number | null }>
}

/** Builds the auth instance. Separate from lib/auth.ts so tests can use a database in memory. */
export function createAuth({ db, baseURL, secret, trustedOrigins, consumeRateLimit }: AuthDeps) {
  return betterAuth({
    baseURL,
    secret,
    trustedOrigins,
    disabledPaths: DISABLED_AUTH_PATHS,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    },
    // Login attempts per IP, counted in Neon: the default in-memory counter is not
    // shared between serverless instances. Enabled only in production (default).
    rateLimit: {
      customRules: {
        "/get-session": false,
        "/sign-in/*": { window: 10 * 60, max: 20 },
        // Both check a password, so they could be used to guess it.
        "/change-password": { window: 10 * 60, max: 10 },
        "/verify-password": { window: 10 * 60, max: 10 },
      },
      customStorage: {
        get: async () => null,
        set: async () => {},
        consume: async (key, rule) => {
          try {
            return await consumeRateLimit([
              { key: hashRateLimitKey(`auth:${key}`), max: rule.max, seconds: rule.window },
            ])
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
        // DRAFT: there is no SMS/WhatsApp provider yet. The plugin is enabled only so
        // people can sign in with phone + password; the code endpoints are disabled
        // above. Never log the phone or the code here.
        sendOTP: async () => {
          throw new Error("Phone codes are not available yet.")
        },
        phoneNumberValidator: async (value) => /^\+\d{7,15}$/.test(value),
      }),
      nextCookies(),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>
