/** Drizzle wraps Neon errors in a failed-query Error with the database error in cause. */
export function hasDatabaseError(error: unknown, code: string): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 4 && current != null; depth++) {
    if (String(current).includes(code)) return true
    current = current instanceof Error ? current.cause : null
  }
  return false
}
