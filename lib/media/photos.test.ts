import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { PHOTO_NAMES, photoUrl } from "./photos"
import es from "../../messages/es.json"
import en from "../../messages/en.json"

const root = process.cwd()

function tsxFiles(dir: string): string[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`
    if (entry.isDirectory()) return tsxFiles(file)
    return entry.name.endsWith(".tsx") ? [file] : []
  })
}

test("every photo has a description in both languages, and nothing else does", () => {
  assert.deepEqual(Object.keys(es.Photos).sort(), [...PHOTO_NAMES].sort())
  assert.deepEqual(Object.keys(en.Photos).sort(), [...PHOTO_NAMES].sort())
  for (const name of PHOTO_NAMES) assert.notEqual(es.Photos[name], en.Photos[name], name)
})

test("two photos never share a file or a description", () => {
  assert.equal(new Set(PHOTO_NAMES.map(photoUrl)).size, PHOTO_NAMES.length)
  for (const photos of [es.Photos, en.Photos]) {
    assert.equal(new Set(Object.values(photos)).size, PHOTO_NAMES.length)
  }
})

test("image descriptions are never written by hand in the code", () => {
  for (const file of ["app", "components"].flatMap(tsxFiles)) {
    // Empty alt (decorative image) and the brand name are the only literals.
    for (const [, alt] of readFileSync(path.join(root, file), "utf8").matchAll(/\balt="([^"]+)"/g)) {
      assert.fail(`${file}: alt="${alt}"`)
    }
  }
})
