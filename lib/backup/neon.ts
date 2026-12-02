import { neon } from "@neondatabase/serverless"
import type { Row, RunTransaction } from "./backup"

/** Only for the scripts of scripts/db-*.ts: the site never uses it. */
export function neonTransaction(url: string): RunTransaction {
  const sql = neon(url)
  return async (queries, { readOnly }) =>
    (await sql.transaction(
      queries.map((query) => sql.query(query.text, query.values ?? [])),
      { isolationLevel: readOnly ? "RepeatableRead" : "Serializable", readOnly },
    )) as Row[][]
}
