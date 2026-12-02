/**
 * Busca en R2 las imágenes de equipos y guías subidas desde el panel que nadie
 * usa. Por defecto SOLO las muestra; con --apply las borra (no se puede deshacer).
 *
 * Una imagen se conserva si su nombre aparece en cualquier tabla de la base de
 * datos o en el código, si no la subió el panel, o si tiene menos de 24 horas
 * (alguien puede estar llenando el formulario).
 *
 * Run: pnpm media:clean [--apply]
 */
import { config } from "dotenv"
config({ path: ".env.local" })

import { existsSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { sql } from "drizzle-orm"
import { db } from "../lib/db"
import {
  CLEANABLE_PREFIXES,
  imageFileName,
  isCleanableKey,
  panelUploadTime,
} from "../lib/storage/panel-images"
import { deleteFromR2, isR2Configured, listR2ObjectsDetailed } from "../lib/storage/r2"
import { isImageInUse } from "../lib/storage/unused-images"

const APPLY = process.argv.includes("--apply")
const MIN_AGE_MS = 24 * 60 * 60 * 1000
const CODE_DIRS = ["app", "components", "hooks", "i18n", "lib", "messages"]
const CODE_FILE = /\.(ts|tsx|js|mjs|json|css|md|mdx|html)$/

/** Text of every database row that mentions a file uploaded by a panel. */
async function readDatabaseMentions(): Promise<string> {
  const tables = await db.execute<{ table_name: string }>(sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  `)
  const chunks: string[] = []
  for (const { table_name } of tables.rows) {
    const rows = await db.execute<{ body: string }>(sql`
      SELECT to_jsonb(t)::text AS body FROM ${sql.identifier(table_name)} t
      WHERE to_jsonb(t)::text ~ '-[0-9]{13}[.](jpg|png|webp|avif|gif)'
    `)
    for (const row of rows.rows) chunks.push(row.body)
  }
  return chunks.join("\n")
}

async function readCode(dir: string): Promise<string> {
  const chunks: string[] = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) chunks.push(await readCode(file))
    else if (CODE_FILE.test(entry.name)) chunks.push(await readFile(file, "utf8"))
  }
  return chunks.join("\n")
}

const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`

async function main() {
  if (!isR2Configured()) {
    console.error("Faltan las variables R2_* en .env.local.")
    process.exit(1)
  }

  const objects = (
    await Promise.all(CLEANABLE_PREFIXES.map((prefix) => listR2ObjectsDetailed(`${prefix}/`)))
  ).flat()

  const databaseText = await readDatabaseMentions()
  const codeText = (await Promise.all(CODE_DIRS.map(readCode))).join("\n")

  const unused: typeof objects = []
  const tally = { manual: 0, recent: 0, used: 0 }
  for (const object of objects) {
    const uploadedAt = panelUploadTime(object.key)
    const name = imageFileName(object.key)
    if (uploadedAt === null) {
      tally.manual++
    } else if (
      !isCleanableKey(object.key) ||
      databaseText.includes(name) ||
      codeText.includes(name)
    ) {
      tally.used++
    } else if (Date.now() - uploadedAt < MIN_AGE_MS) {
      tally.recent++
    } else {
      unused.push(object)
    }
  }

  console.log(`Archivos revisados (Equipos/ y Guias/): ${objects.length}`)
  console.log(`  En uso:                         ${tally.used}`)
  console.log(`  Agregados a mano (no se tocan): ${tally.manual}`)
  console.log(`  De menos de 24 horas:           ${tally.recent}`)
  console.log(`  Sin uso:                        ${unused.length}`)

  if (unused.length === 0) return

  // No image in use at all almost surely means a wrong or empty database.
  if (!objects.some((object) => databaseText.includes(imageFileName(object.key)))) {
    console.error(
      "\nLa base de datos no usa ninguna imagen del panel: ¿es la correcta? No se borra nada."
    )
    process.exit(1)
  }

  console.log("")
  for (const object of unused) {
    console.log(`  - ${object.key} (${kb(object.size)})`)
    if (existsSync(path.join("public", "media", object.key))) {
      console.log("      Hay copia en public/media/: bórrala o media:sync la volverá a subir.")
    }
  }
  console.log(`\nTotal: ${kb(unused.reduce((sum, object) => sum + object.size, 0))}`)

  if (!APPLY) {
    console.log("Vista previa: no se borró nada. Para borrarlas: pnpm media:clean --apply")
    return
  }

  let deleted = 0
  for (const { key } of unused) {
    // Checked again right before deleting, in case someone just used it.
    if (await isImageInUse(key)) {
      console.log(`Se conserva, ahora está en uso: ${key}`)
      continue
    }
    await deleteFromR2(key)
    deleted++
    console.log(`Borrada: ${key}`)
  }
  console.log(`\nListo. Imágenes borradas: ${deleted}.`)
}

main().catch((error) => {
  console.error("Error limpiando imágenes de R2:", error)
  process.exit(1)
})
