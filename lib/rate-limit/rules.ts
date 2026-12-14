import { createHmac } from "node:crypto"
import { normalizeContact } from "@/lib/contacts/normalize"

/** Pure part of the rate limiter (no database, no request): limits and keys. */

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

type Window = { max: number; seconds: number }

/**
 * Visitors at the campsite (or on the same mobile carrier) can share one IP, so
 * the per-IP limits are deliberately looser than one person would need.
 * `contact` limits the email/phone typed in the form: it stops someone from
 * flooding another person's inbox from many different connections.
 */
export const RATE_LIMITS = {
  reserva: { ip: [{ max: 10, seconds: HOUR }], contact: [{ max: 10, seconds: DAY }] },
  publicacion: { ip: [{ max: 10, seconds: HOUR }], contact: [{ max: 10, seconds: DAY }] },
  respuesta: { ip: [{ max: 10, seconds: HOUR }], contact: [{ max: 15, seconds: DAY }] },
  registro: { ip: [{ max: 10, seconds: HOUR }], contact: [{ max: 5, seconds: HOUR }] },
  // Emailed codes. The contact limit protects the inbox and the Resend quota.
  codigo_correo: { ip: [{ max: 10, seconds: HOUR }], contact: [{ max: 5, seconds: HOUR }] },
  // Codes to send by WhatsApp (lib/auth/phone-codes.ts). Nothing is sent to the phone,
  // but each one is a row and, when it arrives, a reply of the business number.
  codigo_telefono: { ip: [{ max: 10, seconds: HOUR }], contact: [{ max: 5, seconds: HOUR }] },
  // Typing a code. Each code also has its own maximum (lib/auth/email-codes.ts).
  verificacion: { ip: [{ max: 30, seconds: HOUR }], contact: [{ max: 25, seconds: HOUR }] },
  // Profile: "that email is taken" must not be used to find out who has an account.
  perfil: { ip: [{ max: 30, seconds: HOUR }], contact: [{ max: 10, seconds: HOUR }] },
  // Checking the password of an open account: it must not be used to guess it.
  clave: { ip: [{ max: 30, seconds: HOUR }], contact: [{ max: 10, seconds: HOUR }] },
  // Cancelling a booking from the account.
  cancelacion: { ip: [{ max: 30, seconds: HOUR }], contact: [{ max: 20, seconds: HOUR }] },
  // "Contact" of a community plan: a person reads a few, a robot reads them all.
  contacto_comunidad: { ip: [{ max: 30, seconds: HOUR }], contact: [] },
  // Saving the language of an account (it changes by hand, a few times).
  preferencia_idioma: { ip: [{ max: 60, seconds: HOUR }], contact: [] },
  // Signatures to upload photos and videos to Cloudinary (4 files per post, several posts).
  subida_media: { ip: [{ max: 40, seconds: HOUR }], contact: [] },
  // Browser errors: a broken page must not fill the error list.
  error_navegador: { ip: [{ max: 20, seconds: 10 * MINUTE }], contact: [] },
  chat: {
    ip: [
      { max: 30, seconds: 10 * MINUTE },
      { max: 200, seconds: DAY },
    ],
    contact: [],
  },
} satisfies Record<string, { ip: Window[]; contact: Window[] }>

export type RateLimitScope = keyof typeof RATE_LIMITS

/**
 * One counter for all visitors together, for what costs money on every call: a
 * limit per IP does not stop many connections. The day starts with its first hit.
 */
const TOTAL_LIMITS: Partial<Record<RateLimitScope, Window>> = {
  chat: { max: 500, seconds: DAY },
}

export type RateLimitEntry = { key: string; max: number; seconds: number }

/** Only this hash reaches the database: never the IP, email or phone itself. */
export function hashRateLimitKey(value: string): string {
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "rate-limit").update(value).digest("hex")
}

/** Shortens an IPv6 to its /64 network: one home or phone owns that whole range. */
function normalizeIp(ip: string): string {
  const address = ip.toLowerCase().replace(/^::ffff:(?=\d+\.)/, "")
  if (!address.includes(":")) return address
  const [head, tail] = address.split("::")
  const start = head ? head.split(":") : []
  const end = tail ? tail.split(":") : []
  const full =
    tail === undefined
      ? start
      : [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end]
  return full
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":")
}

/**
 * Client IP, or null when unknown or local. Vercel overwrites these headers, so
 * a visitor cannot fake them there. Behind another proxy this must be reviewed.
 */
export function getClientIp(headers: Pick<Headers, "get">): string | null {
  const raw = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]
  const ip = raw?.trim()
  if (!ip || ip === "::1" || ip === "127.0.0.1" || ip === "::ffff:127.0.0.1") return null
  return normalizeIp(ip)
}

/** Same inbox, same key: "Ana.Paz+1@gmail.com" counts as "anapaz@gmail.com". */
function canonicalContact(raw: string): string | null {
  const contact = normalizeContact(raw)
  if (!contact) return null
  if (contact.kind === "phone") return contact.value
  const [local, domain] = contact.value.split("@")
  const base = local.split("+")[0]
  return domain === "gmail.com" || domain === "googlemail.com"
    ? `${base.replace(/\./g, "")}@gmail.com`
    : `${base}@${domain}`
}

function entries(scope: RateLimitScope, kind: "ip" | "contact", value: string): RateLimitEntry[] {
  const windows: Window[] = RATE_LIMITS[scope][kind]
  return windows.map(({ max, seconds }) => ({
    key: hashRateLimitKey(`${scope}:${kind}:${seconds}:${value}`),
    max,
    seconds,
  }))
}

export function totalEntries(scope: RateLimitScope): RateLimitEntry[] {
  const total = TOTAL_LIMITS[scope]
  return total ? [{ key: hashRateLimitKey(`${scope}:total:${total.seconds}`), ...total }] : []
}

export function ipEntries(scope: RateLimitScope, ip: string | null): RateLimitEntry[] {
  return ip ? entries(scope, "ip", ip) : []
}

export function contactEntries(
  scope: RateLimitScope,
  contacts: readonly (string | null | undefined)[],
): RateLimitEntry[] {
  const values = new Set(contacts.flatMap((raw) => (raw && canonicalContact(raw)) || []))
  return [...values].flatMap((value) => entries(scope, "contact", value))
}
