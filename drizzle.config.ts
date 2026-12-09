import { config } from "dotenv"
import { defineConfig } from "drizzle-kit"

config({ path: ".env.local" })

/**
 * drizzle-kit connects as the OWNER of the database (neondb_owner): migrations create and
 * change tables. The site never uses this address; it connects as app_user through
 * DATABASE_URL, which cannot change tables (system_architecture.md, section 24.3).
 * `generate` does not connect, so it works without the variable.
 */
const CONNECTS = ["migrate", "push", "studio", "pull", "introspect"]
const ownerUrl = process.env.OWNER_DATABASE_URL
if (!ownerUrl && process.argv.some((arg) => CONNECTS.includes(arg))) {
  throw new Error(
    "OWNER_DATABASE_URL is not set in .env.local. It is the address of the owner (neondb_owner), " +
      "not the one of the site. See section 24.3 of system_architecture.md.",
  )
}

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: ownerUrl ?? "",
  },
})
