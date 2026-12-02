import path from "node:path"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"
import * as schema from "@/lib/db/schema"

/** A real Postgres in memory with every migration of the project. Never touches Neon. */
export async function createTestDb() {
  const client = new PGlite()
  const db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") })
  return { client, db, close: () => client.close() }
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>["db"]
