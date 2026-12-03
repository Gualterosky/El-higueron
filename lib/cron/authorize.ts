import { timingSafeEqual } from "node:crypto"

/** True only for the scheduled calls of Vercel, which carry CRON_SECRET. */
export function isCronRequest(headers: Pick<Headers, "get">): boolean {
  const secret = process.env.CRON_SECRET
  const provided = headers.get("authorization")?.replace(/^Bearer /, "") ?? ""
  // Compare bytes: non-ASCII input can match in characters but not in bytes,
  // and timingSafeEqual throws when the lengths differ.
  const expectedBytes = Buffer.from(secret ?? "")
  const providedBytes = Buffer.from(provided)
  return Boolean(
    secret &&
      providedBytes.length === expectedBytes.length &&
      timingSafeEqual(providedBytes, expectedBytes),
  )
}
