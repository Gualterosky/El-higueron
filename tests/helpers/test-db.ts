import path from "node:path"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"
import * as schema from "@/lib/db/schema"

/**
 * A real Postgres in memory with every migration of the project. Never touches Neon.
 * The migrations run as the owner, like `pnpm db:migrate`; then the tests run as app_user,
 * the role of the site (section 24.3), so a missing grant or policy fails here.
 * `asOwner` is only for tests that need the owner (creating roles, for example).
 */
export async function createTestDb({ asOwner = false }: { asOwner?: boolean } = {}) {
  const client = new PGlite()
  const db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") })
  if (!asOwner) await client.exec("set role app_user")
  return { client, db, close: () => client.close() }
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>["db"]
