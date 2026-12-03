import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

/** Marks left by a UTF-8 file that was opened and saved with another encoding. */
const DAMAGED = /Ã[^a-zA-Z\s]|Ã\s|Â[^a-zA-Z\s]|â€|ðŸ|�/

test("site texts and chatbot knowledge have no damaged letters", () => {
  for (const file of [
    "messages/es.json",
    "messages/en.json",
    "public/Memoria_Camping_El_Higueron.md",
    "public/Memoria_Camping_El_Higueron.en.md",
  ]) {
    const lines = readFileSync(path.join(process.cwd(), file), "utf8").split("\n")
    lines.forEach((line, index) => assert.doesNotMatch(line, DAMAGED, `${file}:${index + 1}`))
  }
})
