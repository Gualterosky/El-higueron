import { createHash } from "node:crypto"
import { redactError, redactPath, redactText, redactValue } from "./redact"

/** Pure part of the error monitor: what is stored about one error. */

export const ERROR_SOURCES = ["server", "request", "client"] as const
export type ErrorSource = (typeof ERROR_SOURCES)[number]

export type ErrorEventInput = {
  source: ErrorSource
  /** Where it happened: "reservas", "/[locale]/muro"… */
  scope: string
  message: string
  stack?: string | null
  path?: string | null
}

export type ErrorEvent = {
  fingerprint: string
  source: ErrorSource
  scope: string
  message: string
  stack: string | null
  path: string | null
}

/** Ids, numbers and quoted values change on every error; the rest identifies it. */
function stable(text: string): string {
  return text
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
    .replace(/https?:\/\/[^\s)]+/g, "<url>")
    .replace(/"[^"]*"|'[^']*'/g, "<text>")
    .replace(/\d+/g, "#")
}

/** Colors that some libraries add for the terminal: unreadable in the panel. */
const TERMINAL_STYLE = new RegExp("\u001b\[[0-9;]*m", "g")

/** Removes private data and gives the same fingerprint to the same error. */
export function buildErrorEvent(input: ErrorEventInput): ErrorEvent {
  const scope = redactText(input.scope, 80)
  const message = redactText(input.message.replace(TERMINAL_STYLE, ""), 500) || "(no message)"
  const fingerprint = createHash("sha256")
    .update([input.source, scope, stable(message)].join("|"))
    .digest("hex")
    .slice(0, 32)
  return {
    fingerprint,
    source: input.source,
    scope,
    message,
    stack: input.stack ? redactText(input.stack, 3000) : null,
    path: input.path ? redactPath(input.path) : null,
  }
}

/** Turns the arguments of console.error("[reservas] x failed:", error) into an error. */
export function fromConsoleArgs(args: unknown[]): ErrorEventInput {
  const error = args.find((arg): arg is Error => arg instanceof Error)
  const label = args.filter((arg): arg is string => typeof arg === "string").join(" ")
  const scope = /\[([\w./ -]{1,60})\]/.exec(label)?.[1] ?? "server"
  const parts = [label.trim()]
  if (error) {
    const safe = redactError(error)
    parts.push(`${safe.name}: ${safe.message}`)
  } else {
    const extra = args.find((arg) => typeof arg === "object" && arg !== null)
    if (extra) parts.push(JSON.stringify(redactValue(extra)))
  }
  return {
    source: "server",
    scope,
    message: parts.filter(Boolean).join(" "),
    stack: error?.stack ?? null,
  }
}

/** Notices that Node prints for developers: nothing failed. */
const NODE_NOTICE = /^\(node:\d+\) (\[\w+\] )?(Experimental|Deprecation)Warning:/

/**
 * Only the published site records errors. Local and preview copies may share its
 * database, and their tests would look like errors of real visitors. During the
 * build there are no visitors yet.
 */
export function shouldRecord(
  input: Pick<ErrorEventInput, "message">,
  env: { VERCEL_ENV?: string; NEXT_PHASE?: string },
): boolean {
  if (env.VERCEL_ENV !== "production" || env.NEXT_PHASE === "phase-production-build") return false
  return !NODE_NOTICE.test(input.message)
}

/** Browser noise that does not come from this site or cannot be fixed here. */
const CLIENT_NOISE = [
  /^Script error\.?$/i,
  /ResizeObserver loop/i,
  /(chrome|moz|safari(-web)?)-extension:/i,
  /^(Uncaught )?(AbortError|NotAllowedError)/i,
  /Failed to fetch|Load failed|NetworkError when attempting/i,
  /Loading chunk .* failed|ChunkLoadError/i,
]

export function isClientNoise(message: string, stack?: string | null): boolean {
  return CLIENT_NOISE.some((pattern) => pattern.test(message) || pattern.test(stack ?? ""))
}
