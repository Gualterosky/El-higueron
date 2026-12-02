import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { EQUIPMENT_CATEGORY_IMAGES } from "@/lib/equipos/category-images"
import {
  imageFileName,
  isCleanableKey,
  keyFromPublicUrl,
  panelUploadTime,
} from "@/lib/storage/panel-images"

const BASE = "https://media.example.com"

test("only panel uploads of equipment and guides can be deleted", () => {
  assert.equal(isCleanableKey("Equipos/casco-rojo-1793726151000.jpg"), true)
  assert.equal(isCleanableKey("Guias/guia-1793726151000.webp"), true)

  assert.equal(isCleanableKey("Novedades/novedad-1793726151000.jpg"), false)
  assert.equal(isCleanableKey("Equipos/Casco 1.png"), false)
  assert.equal(isCleanableKey("Equipos/otra/casco-1793726151000.jpg"), false)
  assert.equal(isCleanableKey("Boulders/IMG_20250920_092321682_HDR.jpg"), false)
  assert.equal(isCleanableKey("Camping/foto-1793726151000.jpg"), false)
  assert.equal(isCleanableKey(""), false)
})

test("category photos fixed in the code are never deleted", () => {
  for (const url of Object.values(EQUIPMENT_CATEGORY_IMAGES)) {
    if (!url) continue
    const key = `Equipos/${decodeURIComponent(imageFileName(url))}`
    assert.equal(isCleanableKey(key), false, key)
  }
})

test("only URLs of our bucket give a key", () => {
  const key = "Equipos/casco-1793726151000.jpg"
  assert.equal(keyFromPublicUrl(`${BASE}/${key}`, BASE), key)
  assert.equal(keyFromPublicUrl(`${BASE}/${key}`, `${BASE}/`), key)
  assert.equal(keyFromPublicUrl(`https://other.example.com/${key}`, BASE), null)
  assert.equal(keyFromPublicUrl(`${BASE}.evil.com/${key}`, BASE), null)
  assert.equal(keyFromPublicUrl(`${BASE}/%E0%A4%A`, BASE), null)
  assert.equal(keyFromPublicUrl(`/${key}`, ""), null)
  assert.equal(keyFromPublicUrl(`/${key}`, undefined), null)
  assert.equal(keyFromPublicUrl(null, BASE), null)
  assert.equal(keyFromPublicUrl("", BASE), null)
})

test("the upload time comes from the file name", () => {
  assert.equal(panelUploadTime("Equipos/casco-1793726151000.jpg"), 1793726151000)
  assert.equal(panelUploadTime("Equipos/Casco 1.png"), null)
})

// The site only knows about code images through category-images.ts. A panel image
// written anywhere else would look unused and get deleted.
test("no other file hardcodes a panel image", () => {
  const offenders: string[] = []
  const visit = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        visit(file)
        continue
      }
      if (!/\.(tsx?|json|css)$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) continue
      if (entry.name === "category-images.ts") continue
      if (/(?:Equipos|Guias)(?:\/|%2F)[a-z0-9-]+-\d{13}\./.test(readFileSync(file, "utf8"))) {
        offenders.push(file)
      }
    }
  }
  for (const dir of ["app", "components", "hooks", "i18n", "lib", "messages"]) visit(dir)
  assert.deepEqual(offenders, [])
})
