export type RetryResult<T> = { ok: true; value: T } | { ok: false; error: unknown }

/**
 * Runs a read and, if it fails, tries once more after a short wait. Only for
 * reads: repeating a write could save it twice.
 * `rethrow` receives every error first, to let through the ones that are not failures.
 */
export async function readWithRetry<T>(
  read: () => Promise<T>,
  { delayMs = 400, rethrow }: { delayMs?: number; rethrow?: (error: unknown) => void } = {},
): Promise<RetryResult<T>> {
  try {
    return { ok: true, value: await read() }
  } catch (error) {
    rethrow?.(error)
  }

  await new Promise((resolve) => setTimeout(resolve, delayMs))

  try {
    return { ok: true, value: await read() }
  } catch (error) {
    rethrow?.(error)
    return { ok: false, error }
  }
}
