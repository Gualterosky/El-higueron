/** Sends browser errors to the site. Runs in the visitor's browser: no secrets here. */

const ENDPOINT = "/api/monitoring/client-error"
const MAX_PER_PAGE = 5

let sent = 0
const seen = new Set<string>()

export function reportClientError(error: unknown, scope: string): void {
  try {
    const known = error instanceof Error ? error : null
    const message = known ? `${known.name}: ${known.message}` : String(error)
    // A server error was already saved by the server: the digest identifies it.
    if (known && "digest" in known && known.digest) return
    if (sent >= MAX_PER_PAGE || seen.has(message)) return
    seen.add(message)
    sent += 1
    const body = JSON.stringify({
      scope: scope.slice(0, 80),
      message: message.slice(0, 500),
      stack: known?.stack?.slice(0, 3000),
      // Only the path: the query may carry private data.
      path: window.location.pathname.slice(0, 300),
    })
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {
    // Reporting must never cause another error.
  }
}
