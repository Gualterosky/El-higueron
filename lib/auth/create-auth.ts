import { betterAuth } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { admin, phoneNumber, twoFactor } from "better-auth/plugins"
import { isClosureExpired, reopenAccount } from "@/lib/auth/close-account"
import {
  GOOGLE_CONSENT_COOKIE,
  GOOGLE_ERRORS,
  attachGoogleConsent,
  findRole,
  hasPendingGoogleConsent,
  isOAuthCallback,
  type GoogleCredentials,
} from "@/lib/auth/google-sign-in"
import { TWO_FACTOR_ISSUER } from "@/lib/auth/two-factor-policy"
import { claimVerifiedEmail } from "@/lib/contacts/claim"
import type { db as appDb } from "@/lib/db"
import * as schema from "@/lib/db/schema"
import { recordAccountLocked } from "@/lib/auth/security-alerts"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { hashRateLimitKey, type RateLimitEntry } from "@/lib/rate-limit/rules"

/**
 * Better Auth endpoints that this site does not use. They answer 404 over HTTP;
 * `auth.api.*` calls made by the server keep working.
 * - Phone codes of Better Auth: a correct code would open a session without the
 *   password. Phones are proved by our own WhatsApp flow instead (section 35).
 * - Sign-up: only the registration form, which records the privacy consent.
 *   /sign-in/social stays open for Google (section 34): the hooks below ask for
 *   that consent before creating an account. Linking from a session is closed.
 * - Password and sessions: only lib/auth/security-actions.ts, which limits the
 *   tries, sends the notice and never shows the session tokens.
 * - Admin: user management goes through lib/auth/user-actions.ts.
 * - Nothing else of Better Auth is called by the browser (revisión 2026-12-12, section 37.9): the
 *   site only uses sign-in with email, phone and Google, sign-out, the session, the callback of
 *   Google and the two endpoints of the second step. The accounts list, the token routes, the
 *   session update and the reset link are closed too.
 * - Second step: turning it on or off and new backup codes go through
 *   lib/auth/two-factor-actions.ts (role checks, limits, notices). Only the two
 *   endpoints that the login form needs stay open: verify-totp and verify-backup-code.
 *   There are no codes by email or SMS (send-otp, verify-otp).
 */
export const DISABLED_AUTH_PATHS = [
  "/sign-up/email",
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
  "/update-session",
  "/list-accounts",
  "/account-info",
  "/get-access-token",
  "/refresh-token",
]

/**
 * Routes with a parameter in the path: `disabledPaths` compares the whole address, so it cannot
 * close them. The hook below answers 404 for them.
 */
const DISABLED_PARAM_PATHS = ["/reset-password/:token"]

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
  /** Sign-in with Google (section 34). Null: the provider does not exist. */
  google?: GoogleCredentials | null
}

/** Wrong or right: tries to sign in to ONE account, from any number of connections. */
export const ACCOUNT_SIGN_IN_LIMIT = { max: 10, seconds: 15 * 60 }

/**
 * The limit of Better Auth counts by IP and path, so someone who guesses one password on
 * thousands of connections never reaches it. This one counts by the account that is being
 * opened (email or phone typed in the form). Cost: whoever knows an email can block that
 * account's sign-in for up to 15 minutes; the password is still safe.
 */
const ACCOUNT_SIGN_IN_PATHS = { "/sign-in/email": "email", "/sign-in/phone-number": "phoneNumber" } as const

/** Rejects a sign-in with Google. Better Auth sends the person to the error page
 *  of the form with `?error=<code>`. */
function googleError(code: string): APIError {
  return new APIError("FORBIDDEN", { code, message: code })
}

/** Google gives tokens to call its APIs. The site never calls them: they are not kept. */
const NO_PROVIDER_TOKENS = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
}

/** Builds the auth instance. Separate from lib/auth.ts so tests can use a database in memory. */
export function createAuth({
  db,
  baseURL,
  secret,
  trustedOrigins,
  consumeRateLimit,
  onAccountReopened,
  google,
}: AuthDeps) {
  const closureDeps = { db: db as unknown as typeof appDb }

  /** Google is only for visitors: the team signs in with password and second step. */
  async function rejectTeamAccount(userId: string) {
    const role = await findRole(closureDeps, userId)
    if (role && role !== "visitante") throw googleError(GOOGLE_ERRORS.team)
  }

  return betterAuth({
    baseURL,
    secret,
    trustedOrigins,
    disabledPaths: DISABLED_AUTH_PATHS,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    // Errors that happen before Better Auth knows the form (an expired Google answer):
    // the login page explains them instead of the default page of Better Auth. Without
    // a language: proxy.ts adds the one of the visitor and keeps `?error=`.
    onAPIError: { errorURL: new URL("/login", baseURL).toString() },
    socialProviders: google
      ? {
          google: {
            clientId: google.clientId,
            clientSecret: google.clientSecret,
            // A new account only from the registration form (requestSignUp), which
            // records the privacy consent first. The hooks check it again.
            disableImplicitSignUp: true,
            // Only the redirect to Google: no tokens sent by the browser (One Tap).
            disableIdTokenSignIn: true,
            prompt: "select_account",
          },
        }
      : undefined,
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
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (DISABLED_PARAM_PATHS.includes(ctx.path)) throw new APIError("NOT_FOUND", { message: "Not found" })
        // Only what comes over HTTP: the server's own password checks have their own limits.
        const field = ACCOUNT_SIGN_IN_PATHS[ctx.path as keyof typeof ACCOUNT_SIGN_IN_PATHS]
        if (!field || !ctx.request) return
        const typed = (ctx.body as Record<string, unknown> | undefined)?.[field]
        if (typeof typed !== "string" || !typed.trim()) return
        const account = field === "email" ? typed.trim().toLowerCase() : typed.replace(/\D/g, "")
        let allowed = true
        try {
          allowed = (
            await consumeRateLimit([
              { key: hashRateLimitKey(`auth-account:${field}:${account}`), ...ACCOUNT_SIGN_IN_LIMIT },
            ])
          ).allowed
        } catch (error) {
          // Same as the limit by IP: if the counter fails, the sign-in goes on.
          console.error("[rate-limit] account sign-in check failed, allowing the request:", error)
        }
        if (!allowed) {
          // The administrators see it in the panel. Failing to leave the alert must not change the answer.
          try {
            await recordAccountLocked(closureDeps.db, field, typed)
          } catch (error) {
            console.error("[auth] the alert of a locked account could not be saved:", error)
          }
          throw new APIError("TOO_MANY_REQUESTS", { message: "Too many requests. Please try again later." })
        }
      }),
    },
    databaseHooks: {
      // Only the answer of Google (`/callback/:id`) is checked here: the forms and
      // /admin/usuarios create accounts through other routes.
      user: {
        create: {
          before: async (newUser, ctx) => {
            if (!isOAuthCallback(ctx)) return
            if (!newUser.emailVerified) throw googleError(GOOGLE_ERRORS.emailNotVerified)
            const consentId = ctx?.getCookie(GOOGLE_CONSENT_COOKIE)
            if (!(await hasPendingGoogleConsent(closureDeps, consentId))) {
              throw googleError(GOOGLE_ERRORS.consent)
            }
            // The photo of Google is not used by the site: it is not kept.
            return { data: { ...newUser, image: null } }
          },
          after: async (createdUser, ctx) => {
            if (!isOAuthCallback(ctx)) return
            try {
              const consentId = ctx?.getCookie(GOOGLE_CONSENT_COOKIE)
              if (consentId) await attachGoogleConsent(closureDeps, consentId, createdUser.id)
              // Same as a correct code: earlier bookings with that email appear in the account.
              await claimVerifiedEmail(closureDeps, {
                userId: createdUser.id,
                email: createdUser.email,
                name: createdUser.name,
              })
            } catch (error) {
              console.error("[auth] a Google account could not be completed:", error)
            }
          },
        },
      },
      account: {
        create: {
          before: async (newAccount, ctx) => {
            if (!isOAuthCallback(ctx)) return
            await rejectTeamAccount(newAccount.userId)
            return { data: { ...newAccount, ...NO_PROVIDER_TOKENS } }
          },
        },
        update: {
          before: async (changes, ctx) => {
            if (!isOAuthCallback(ctx)) return
            return { data: { ...changes, ...NO_PROVIDER_TOKENS } }
          },
        },
      },
      session: {
        create: {
          before: async (newSession, ctx) => {
            // Also for a visitor who joined the team after linking Google.
            if (isOAuthCallback(ctx)) await rejectTeamAccount(newSession.userId)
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
        // Enabled only so people can sign in with phone + password; its code endpoints
        // are disabled above. Phones are proved by a WhatsApp message that the team checks
        // by hand (lib/auth/phone-review-actions.ts, section 35). Never log the phone or the code here.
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
