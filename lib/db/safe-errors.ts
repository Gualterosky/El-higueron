import { DrizzleQueryError } from "drizzle-orm"

/**
 * Database errors normally carry the values of the query: session tokens,
 * emails, phones. They end up in the server logs and, in development, in the
 * browser console. Here those values are removed and the real cause is added.
 */

type PostgresError = Error & { code?: string; detail?: string; where?: string }

/** Removes private values from the original error; keeps `code` and `constraint`. */
function cleanCause(cause: unknown): void {
  if (!(cause instanceof Error)) return
  const error = cause as PostgresError
  // "Key (email)=(ana@mail.com) already exists", "Failing row contains (...)"
  if (error.detail) error.detail = undefined
  if (error.where) error.where = undefined
  // Class 22 (wrong data) repeats the value: invalid input syntax for type uuid: "..."
  if (error.code?.startsWith("22")) {
    const safe = error.message.replace(/"[\s\S]*"/, '"<hidden>"')
    error.stack = error.stack?.replace(error.message, () => safe)
    error.message = safe
  }
}

/** "Error connecting to database: fetch failed (ECONNRESET)" */
function describe(cause: unknown): string {
  const texts: string[] = []
  const codes: string[] = []
  let current: unknown = cause
  for (let depth = 0; current instanceof Error && depth < 4; depth += 1) {
    const { code, sourceError } = current as { code?: unknown; sourceError?: unknown }
    if (current.message) texts.push(current.message)
    if (typeof code === "string" && code) codes.push(code)
    current = current.cause ?? sourceError
  }
  const text = texts.find(Boolean) ?? "unknown"
  return codes.length ? `${text} (${codes.join(", ")})` : text
}

export function toSafeDbError(error: unknown): unknown {
  if (!(error instanceof DrizzleQueryError)) {
    cleanCause(error)
    return error
  }

  cleanCause(error.cause)
  // A new error is needed: the stack of the original one also has the values.
  const safe = new DrizzleQueryError(
    `${error.query}\ncause: ${describe(error.cause)}`,
    ["<hidden>"],
    error.cause,
  )
  safe.query = error.query
  return safe
}

type Executable = { execute: (...args: never[]) => Promise<unknown> }
type Session = {
  prepareQuery: (...args: never[]) => Executable
  batch: (...args: never[]) => Promise<unknown>
}

/** Every query and batch of this client throws errors without private values. */
export function withSafeErrors<T extends object>(db: T): T {
  const { session } = (db as unknown as { _: { session: Session } })._
  const prepareQuery = session.prepareQuery.bind(session)
  const batch = session.batch.bind(session)

  session.prepareQuery = (...args) => {
    const prepared = prepareQuery(...args)
    const execute = prepared.execute.bind(prepared)
    prepared.execute = async (...executeArgs) => {
      try {
        return await execute(...executeArgs)
      } catch (error) {
        throw toSafeDbError(error)
      }
    }
    return prepared
  }

  session.batch = async (...args) => {
    try {
      return await batch(...args)
    } catch (error) {
      throw toSafeDbError(error)
    }
  }

  return db
}
