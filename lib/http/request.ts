/** Checks shared by the public Route Handlers that browsers of this site call. */

/**
 * True when the browser says the request comes from a page of this site. A
 * program can fake both headers, so every caller also needs a rate limit.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin")
  const host = request.headers.get("host")
  return Boolean(origin && host && URL.canParse(origin) && new URL(origin).host === host)
}

/**
 * The body as text, or null when it is longer than `max` bytes. Reading stops
 * there: a huge body is never held in memory, whatever `content-length` says.
 */
export async function readTextUpTo(request: Request, max: number): Promise<string | null> {
  if (Number(request.headers.get("content-length") ?? 0) > max) return null
  if (!request.body) return ""
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString("utf8")
}
