import { fromConsoleArgs, type ErrorEventInput } from "./event"
import { redactValue } from "./redact"

/**
 * Every console.error and console.warn of the server, also from libraries, is
 * written without private data. Errors are sent to `report` too, so the catch
 * blocks of the project need nothing more than console.error("[area] …", error).
 */

type ConsoleLike = Pick<Console, "error" | "warn">

const INSTALLED = Symbol.for("higueron.safe-console")
/** An error can be printed here and also reach onRequestError: count it once. */
const reported = new WeakSet<Error>()

export function markReported(error: unknown): boolean {
  if (!(error instanceof Error)) return true
  if (reported.has(error)) return false
  reported.add(error)
  return true
}

export function installSafeConsole(
  target: ConsoleLike & { [INSTALLED]?: boolean },
  report: (input: ErrorEventInput) => void,
): void {
  if (target[INSTALLED]) return
  target[INSTALLED] = true
  const original = { error: target.error.bind(target), warn: target.warn.bind(target) }
  let busy = false

  target.warn = (...args: unknown[]) => original.warn(...args.map((arg) => redactValue(arg)))

  target.error = (...args: unknown[]) => {
    original.error(...args.map((arg) => redactValue(arg)))
    // `busy`: an error printed while reporting must not start another report.
    if (busy) return
    const error = args.find((arg) => arg instanceof Error)
    if (error && !markReported(error)) return
    busy = true
    try {
      report(fromConsoleArgs(args))
    } catch {
      // Reporting must never break the code that logs.
    } finally {
      busy = false
    }
  }
}
