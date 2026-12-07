import { betterAuth } from "better-auth"
import { APIError } from "better-auth/api"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { admin, phoneNumber, twoFactor } from "better-auth/plugins"
import { isClosureExpired, reopenAccount } from "@/lib/auth/close-account"
import { TWO_FACTOR_ISSUER } from "@/lib/auth/two-factor-policy"
import type { db as appDb } from "@/lib/db"
import * as schema from "@/lib/db/schema"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { hashRateLimitKey, type RateLimitEntry } from "@/lib/rate-limit/rules"

/**
 * Better Auth endpoints that this site does not use. They answer 404 over HTTP;
 * `auth.api.*` calls made by the server keep working.
 * - Phone codes: nothing sends them yet, and a correct code would open a session
 *   without the password.
 * - Sign-up: only the registration form, which records the privacy consent.
 * - Password and sessions: only lib/auth/security-actions.ts, which limits the
 *   tries, sends the notice and never shows the session tokens.
 * - Admin: user management goes through lib/auth/user-actions.ts.
 * - Second step: turning it on or off and new backup codes go through
 *   lib/auth/two-factor-actions.ts (role checks, limits, notices). Only the two
 *   endpoints that the login form needs stay open: verify-totp and verify-backup-code.
 *   There are no codes by email or SMS (send-otp, verify-otp).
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
  "/change-password",
  "/verify-password",
  "/list-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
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
  "/two-factor/enable",
  "/two-factor/disable",
  "/two-factor/get-totp-uri",
  "/two-factor/generate-backup-codes",
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
]

type AuthDeps = {
  db: Parameters<typeof drizzleAdapter>[0]
  baseURL: string
  secret: string | undefined
  trustedOrigins: string[]
  consumeRateLimit: (
    entries: RateLimitEntry[],
  ) => Promise<{ allowed: boolean; retryAfter: number | null }>
  /** Someone recovered an account that was being closed. */
  onAccountReopened?: (userId: string, locale: string) => void | Promise<void>
}

/** Builds the auth instance. Separate from lib/auth.ts so tests can use a database in memory. */
export function createAuth({ db, baseURL, secret, trustedOrigins, consumeRateLimit, onAccountReopened }: AuthDeps) {
  const closureDeps = { db: db as unknown as typeof appDb }
  return betterAuth({
    baseURL,
    secret,
    trustedOrigins,
    disabledPaths: DISABLED_AUTH_PATHS,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      // No email is sent by Better Auth: the login form asks for a code of ours
      // (lib/auth/email-verification.ts). Signing in with a phone is not affected.
      requireEmailVerification: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    },
    // Login attempts per IP, counted in Neon: the default in-memory counter is not
    // shared between serverless instances. Enabled only in production (default).
    rateLimit: {
      customRules: {
        "/get-session": false,
        "/sign-in/*": { window: 10 * 60, max: 20 },
        // Typing the code of the second step. Each try also counts per account (twoFactor below).
        "/two-factor/*": { window: 10 * 60, max: 20 },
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
    databaseHooks: {
      session: {
        create: {
          before: async (newSession) => {
            let expired = false
            try {
              expired = await isClosureExpired(closureDeps, newSession.userId)
            } catch (error) {
              // Nobody is left out for this: the cron never deletes an account in use.
              console.error("[auth] the closing of an account could not be checked:", error)
            }
            // Same answer as an account that no longer exists.
            if (expired) {
              throw new APIError("UNAUTHORIZED", {
                code: "INVALID_EMAIL_OR_PASSWORD",
                message: "Invalid email or password",
              })
            }
          },
          // After, so a blocked account (banned) that cannot sign in is not recovered.
          after: async (newSession) => {
            try {
              const reopened = await reopenAccount(closureDeps, newSession.userId)
              if (reopened) await onAccountReopened?.(newSession.userId, reopened.locale)
            } catch (error) {
              console.error("[auth] an account could not be reopened:", error)
            }
          },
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
      // Second step with an authenticator app (Google Authenticator, Microsoft
      // Authenticator…) and 10 backup codes. With it on, a right password opens no
      // session: the login form asks for the code (/two-factor/verify-totp). Works for
      // email and phone sign-in. 5 tries per sign-in; 10 wrong codes in a row lock the
      // second step of that account for 15 minutes. No "trust this device".
      twoFactor({
        issuer: TWO_FACTOR_ISSUER,
        twoFactorCookieMaxAge: 10 * 60,
      }),
      nextCookies(),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>
