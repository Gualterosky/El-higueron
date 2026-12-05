import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

const root = process.cwd()
const read = (file: string) => readFileSync(path.join(root, file), "utf8")

function tsxFiles(dir: string): string[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`
    if (entry.isDirectory()) return tsxFiles(file)
    return entry.name.endsWith(".tsx") ? [file] : []
  })
}

const sources = ["app", "components"].flatMap(tsxFiles).map((file) => ({ file, code: read(file) }))

test("every font is listed in the fonts section of system_architecture.md", () => {
  const doc = read("system_architecture.md")
  const start = doc.indexOf("## Tipografías del sitio")
  assert.ok(start >= 0, "the fonts section is missing")
  const section = doc.slice(start, doc.indexOf("\n## ", start + 1))

  for (const name of readdirSync(path.join(root, "lib/fonts"))) {
    if (name.endsWith(".test.ts")) continue
    const imported = read(`lib/fonts/${name}`).match(/import \{([^}]+)\} from "next\/font\/google"/)
    assert.ok(imported, `${name} does not import a font`)
    assert.ok(section.includes(`lib/fonts/${name}`), `lib/fonts/${name} is not documented`)
    for (const font of imported[1].split(",").map((part) => part.trim()).filter(Boolean)) {
      assert.ok(section.includes(font.replaceAll("_", " ")), `${font} is not documented`)
    }
  }
})

test("fonts are only loaded from lib/fonts", () => {
  for (const { file, code } of sources) {
    assert.ok(!code.includes("next/font"), `${file} loads a font outside lib/fonts`)
  }
})

test("display fonts never get a fake bold", () => {
  for (const { file, code } of sources) {
    for (const [classes] of code.matchAll(/"[^"\n]*\bfont-(?:brand|title)\b[^"\n]*"/g)) {
      assert.doesNotMatch(classes, /\bfont-(?:medium|semibold|bold|extrabold|black)\b/, `${file}: ${classes}`)
    }
  }
})

test("the brand name always uses the brand font", () => {
  for (const { file, code } of sources) {
    for (const [, tag] of code.matchAll(/<([^<>]*)>\s*(?:\{t(?:Nav)?\("brand"\)\}|El Higuerón)\s*</g)) {
      // next/og pictures (opengraph-image.tsx) have no classes: they name the font.
      assert.match(tag, /\bfont-brand\b|fontFamily: "Joti One"/, `${file}: <${tag}>`)
    }
  }
})
