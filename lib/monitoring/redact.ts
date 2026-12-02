/**
 * Removes private data from texts before they are logged or stored. Pure: no
 * database, no request. Order matters: the most specific patterns go first.
 */

const HIDDEN = "<hidden>"

const RULES: [RegExp, string][] = [
  // postgres://user:password@host
  [/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, `$1${HIDDEN}@`],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, HIDDEN],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${HIDDEN}`],
  // JSON web tokens
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(\.[A-Za-z0-9_-]*)?/g, HIDDEN],
  // Keys of OpenAI, Resend, Neon and AWS
  [/\b(sk-|re_|npg_|AKIA)[A-Za-z0-9_-]{12,}/g, HIDDEN],
  // password: "x", token=x, "authorization":"x", cookie: x
  [
    /(["']?\b(?:pass(?:word|wd|phrase)?|contrase(?:ñ|n)a|clave|secret|token|otp|code|api[_-]?key|authorization|cookie|set-cookie|session[_-]?token)\b["']?\s*[:=]\s*)(["'])(?:(?!\2)[\s\S])*\2/gi,
    `$1"${HIDDEN}"`,
  ],
  [
    /(\b(?:pass(?:word|wd|phrase)?|contrase(?:ñ|n)a|clave|secret|token|otp|api[_-]?key|session[_-]?token)\b\s*[:=]\s*)(?!["'<])[^\s,;&})\]]+/gi,
    `$1${HIDDEN}`,
  ],
  // Emails, also written as %40 inside a URL
  [/[A-Za-z0-9._+-]+(?:@|%40)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, "<email>"],
  // Phones: +57 300 123 4567, +573001234567, 300 123 4567, 3001234567
  [/(?<![\w.-])\+\d[\d\s().-]{6,17}\d(?![\w-])/g, "<phone>"],
  [/(?<![\w.-])3\d{2}[\s.-]?\d{3}[\s.-]?\d{4}(?![\w-])/g, "<phone>"],
  // IPv4, but not versions such as 1.2.3
  [/(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w.])/g, "<ip>"],
]

export function redactText(value: string, maxLength = 4000): string {
  // Cut first, with some margin, so a huge text cannot make this slow.
  let text = value.length > maxLength * 2 ? value.slice(0, maxLength * 2) : value
  for (const [pattern, replacement] of RULES) text = text.replace(pattern, replacement)
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}

/** Path without the query string or hash: they may carry emails or tokens. */
export function redactPath(value: string): string {
  return redactText(value.split(/[?#]/)[0] ?? "", 300)
}

const SECRET_KEY =
  /pass|contrase|clave|secret|token|otp|api.?key|authorization|cookie|email|correo|phone|tel[eé]fono|contact|^to$|^from$|replyTo|html|headers/i

/** A plain `code` of digits may be a verification code; error codes live in errors. */
function isSecret(key: string, value: unknown): boolean {
  return SECRET_KEY.test(key) || (/^code$/i.test(key) && /^\d{4,8}$/.test(String(value)))
}

type ErrorLike = Error & { code?: unknown; digest?: unknown; status?: unknown }

/** "Name: message (code)" plus its stack and causes, without private data. */
export function redactError(error: Error): Error {
  const source = error as ErrorLike
  const safe = new Error(redactText(source.message)) as ErrorLike
  safe.name = source.name
  safe.stack = source.stack ? redactText(source.stack, 6000) : undefined
  for (const key of ["code", "digest", "status"] as const) {
    const value = source[key]
    if (typeof value === "number") safe[key] = value
    if (typeof value === "string") safe[key] = redactText(value, 100)
  }
  if (source.cause instanceof Error) safe.cause = redactError(source.cause)
  return safe
}

/** Same value, ready to be logged. Never throws, whatever it receives. */
export function redactValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return redactText(value)
  if (value === null || typeof value !== "object") {
    return typeof value === "function" || typeof value === "symbol" ? String(value.toString()).slice(0, 80) : value
  }
  if (depth >= 4) return "<object>"
  try {
    if (value instanceof Error) return redactError(value)
    if (value instanceof Date) return value
    if (Array.isArray(value)) return value.slice(0, 20).map((item) => redactValue(item, depth + 1))
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 40)
        .map(([key, item]) => [key, isSecret(key, item) ? HIDDEN : redactValue(item, depth + 1)]),
    )
  } catch {
    return "<unreadable>"
  }
}
