import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { CHOICE_MAX_AGE_DAYS, parseChoice, serializeChoice } from "./external-choice"
import { COOKIE_POLICY_VERSION } from "./policy"

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2027, 0, 10)

test("a choice is kept for a year and then the notice asks again", () => {
  for (const choice of ["allowed", "rejected"] as const) {
    const saved = serializeChoice(choice, NOW)
    assert.equal(parseChoice(saved, NOW), choice)
    assert.equal(parseChoice(saved, NOW + (CHOICE_MAX_AGE_DAYS - 1) * DAY), choice)
    assert.equal(parseChoice(saved, NOW + CHOICE_MAX_AGE_DAYS * DAY), null)
  }
})

test("a choice made under another cookie policy does not count", () => {
  const saved = JSON.stringify({ choice: "allowed", savedAt: NOW, policy: "2026-12-09" })
  assert.equal(parseChoice(saved, NOW), null)
})

test("the old format, damaged values and dates in the future ask again", () => {
  const future = serializeChoice("allowed", NOW + 30 * DAY)
  const noDate = JSON.stringify({ choice: "allowed", policy: COOKIE_POLICY_VERSION })
  for (const saved of [null, "", "allowed", "rejected", "null", "{", "{}", "1", noDate, future]) {
    assert.equal(parseChoice(saved, NOW), null, String(saved))
  }
})

test("the cookie policy shows the date of its version and how long the choice lasts", () => {
  for (const [file, locale] of [["messages/es.json", "es-CO"], ["messages/en.json", "en-US"]] as const) {
    const { cookies } = JSON.parse(readFileSync(file, "utf8")).LegalPages
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" })
      .format(new Date(COOKIE_POLICY_VERSION))
    assert.ok(cookies.updated.includes(date), `${file}: "${cookies.updated}" is not ${date}`)

    const items: string[] = cookies.sections.flatMap((section: { items?: string[] }) => section.items ?? [])
    const item = items.find((text) => text.startsWith("higueron:external-media:v1"))
    assert.ok(item?.includes(`${CHOICE_MAX_AGE_DAYS} d`), `${file} does not say ${CHOICE_MAX_AGE_DAYS} days`)
  }
})
