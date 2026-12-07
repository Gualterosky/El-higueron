/**
 * Removes the second sign-in step of ONE account and closes its sessions (section 33).
 * For the main administrator when the phone and the backup codes are lost: nobody else can
 * do it from the panel. Run it on this computer only (it uses DATABASE_URL of .env.local):
 *
 *   pnpm auth:quitar-segundo-paso correo@ejemplo.com
 *
 * The next sign-in is with the password only, and an administrator is sent straight to
 * /segundo-paso to turn it on again with the new phone.
 */
import { config } from "dotenv"
import { eq } from "drizzle-orm"

config({ path: ".env.local" })

async function main() {
  const email = process.argv[2]?.trim().toLowerCase()
  if (!email || !email.includes("@")) {
    throw new Error("Usage: pnpm auth:quitar-segundo-paso correo@ejemplo.com")
  }

  const { db } = await import("../lib/db")
  const { user } = await import("../lib/db/schema")
  const { removeTwoFactor } = await import("../lib/auth/two-factor")

  const [found] = await db
    .select({ id: user.id, role: user.role, enabled: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.email, email))
    .limit(1)
  if (!found) throw new Error(`No account has the email ${email}.`)

  await removeTwoFactor({ db }, found.id)
  console.log(
    found.enabled
      ? `Done: ${email} (${found.role}) signs in with the password only. Its sessions were closed.`
      : `${email} did not have the second step on. Its sessions were closed anyway.`,
  )
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
