import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { LEGAL_DOCS_UPDATED, LEGAL_INFO } from "./legal-info"

// Texts that repeat these facts by hand: they must change together.
const date = (locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(LEGAL_DOCS_UPDATED))
const read = (path: string) => readFileSync(path, "utf8")

test("the legal pages and the knowledge base show the date of the last legal change", () => {
  for (const [files, text] of [
    [["messages/es.json", "public/Memoria_Camping_El_Higueron.md"], date("es-CO")],
    [["messages/en.json"], date("en-US")],
    // The legal section of the English knowledge base is still written in Spanish.
    [["public/Memoria_Camping_El_Higueron.en.md"], date("es-CO")],
  ] as const) {
    for (const file of files) assert.ok(read(file).includes(text), `${file} does not say "${text}"`)
  }
})

test("the knowledge base gives the official WhatsApp number", () => {
  const digits = LEGAL_INFO.phone.replace(/\D/g, "").slice(2)
  for (const file of ["public/Memoria_Camping_El_Higueron.md", "public/Memoria_Camping_El_Higueron.en.md"]) {
    assert.ok(read(file).replace(/[ -]/g, "").includes(digits), `${file} does not have ${LEGAL_INFO.phone}`)
  }
})
