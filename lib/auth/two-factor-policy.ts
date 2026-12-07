import type { Role } from "@/lib/auth/roles"

/**
 * Second sign-in step (system_architecture.md, section 33). Pure: no database, no request.
 *
 * - Administrators MUST have it: without it the panels and their Server Actions refuse them
 *   and send them to /segundo-paso.
 * - Staff MAY turn it on (or off) from "My profile".
 * - Visitors do not have it.
 */
export const TWO_FACTOR_REQUIRED_ROLES: readonly Role[] = ["administrador"]
export const TWO_FACTOR_ROLES: readonly Role[] = ["administrador", "staff"]

/** Name shown in the authenticator app, above the code. */
export const TWO_FACTOR_ISSUER = "El Higuerón"

/** Codes of the authenticator app: 6 digits. */
export const TOTP_CODE_LENGTH = 6

type TwoFactorUser = { role: Role; twoFactorEnabled: boolean }

export function canUseTwoFactor(role: Role): boolean {
  return TWO_FACTOR_ROLES.includes(role)
}

export function isTwoFactorRequired(role: Role): boolean {
  return TWO_FACTOR_REQUIRED_ROLES.includes(role)
}

/** True when this account must turn on the second step before using the panel. */
export function needsTwoFactorSetup(user: TwoFactorUser): boolean {
  return isTwoFactorRequired(user.role) && !user.twoFactorEnabled
}

export function isTotpCode(value: unknown): value is string {
  return typeof value === "string" && new RegExp(`^\\d{${TOTP_CODE_LENGTH}}$`).test(value)
}

/** Backup codes look like "Ab3dE-9xYz1". Case matters: they are compared as they were made. */
export function normalizeBackupCode(value: string): string | null {
  const compact = value.trim().replace(/[\s-]/g, "")
  if (!/^[A-Za-z0-9]{10}$/.test(compact)) return null
  return `${compact.slice(0, 5)}-${compact.slice(5)}`
}

/**
 * The plugin writes the account's email in the app ("El Higuerón:ana@…"). Accounts that only
 * have a phone carry a technical email, so the app shows their name instead.
 */
export function buildTotpUri(pluginUri: string, accountLabel: string): string | null {
  const query = pluginUri.split("?")[1]
  if (!pluginUri.startsWith("otpauth://totp/") || !query) return null
  const params = new URLSearchParams(query)
  const secret = params.get("secret")
  if (!secret) return null
  const out = new URLSearchParams({
    secret,
    issuer: TWO_FACTOR_ISSUER,
    digits: params.get("digits") ?? String(TOTP_CODE_LENGTH),
    period: params.get("period") ?? "30",
  })
  const label = `${encodeURIComponent(TWO_FACTOR_ISSUER)}:${encodeURIComponent(accountLabel)}`
  return `otpauth://totp/${label}?${out.toString()}`
}

/** The key to type by hand in the app, in groups of 4 so it is easier to copy. */
export function manualKeyFromUri(uri: string): string | null {
  const secret = new URLSearchParams(uri.split("?")[1] ?? "").get("secret")
  return secret ? secret.replace(/(.{4})(?=.)/g, "$1 ") : null
}
