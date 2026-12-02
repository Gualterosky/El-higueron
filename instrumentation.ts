import type { Instrumentation } from "next"

/** Runs once when the server starts (system_architecture.md section 24). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const [{ installSafeConsole }, { reportError }] = await Promise.all([
    import("@/lib/monitoring/console"),
    import("@/lib/monitoring/report"),
  ])
  installSafeConsole(console, reportError)
}

/** Errors that nobody caught: pages, Route Handlers and Server Actions. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const [{ markReported }, { reportError }] = await Promise.all([
    import("@/lib/monitoring/console"),
    import("@/lib/monitoring/report"),
  ])
  if (!markReported(error)) return
  const known = error instanceof Error ? error : null
  reportError({
    source: "request",
    scope: context.routePath || "request",
    message: known ? `${known.name}: ${known.message}` : String(error),
    stack: known?.stack,
    path: request.path,
  })
}
