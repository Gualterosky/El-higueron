import assert from "node:assert/strict"
import test from "node:test"
import { buildLlmsTxt } from "./llms-txt"
import { DEFAULT_HIDDEN_SECTIONS, DEFAULT_OPENING_HOURS, DEFAULT_SITE_PRICES } from "@/lib/site-settings/types"

const base = {
  siteUrl: "https://elhigueron.xyz",
  prices: { ...DEFAULT_SITE_PRICES, camping: 20000 },
  openingHours: DEFAULT_OPENING_HOURS,
  hidden: DEFAULT_HIDDEN_SECTIONS,
  maintenanceMode: false,
}

test("llms.txt uses the panel's prices and lists the visible pages", () => {
  const text = buildLlmsTxt(base)
  assert.match(text, /^# Camping El Higuerón\n\n> /)
  assert.match(text, /Camping: \$20\.000 COP por persona por noche/)
  assert.match(text, /\(https:\/\/elhigueron\.xyz\/es\/reservas\)/)
  assert.doesNotMatch(text, /\/es\/historia/)
})

test("llms.txt leaves out pages hidden from the panel, and only the legal ones in maintenance", () => {
  assert.doesNotMatch(buildLlmsTxt({ ...base, hidden: { ...DEFAULT_HIDDEN_SECTIONS, reservas: true } }), /\/es\/reservas/)
  const maintenance = buildLlmsTxt({ ...base, maintenanceMode: true })
  assert.doesNotMatch(maintenance, /\/es\/camping\)/)
  assert.match(maintenance, /\/es\/politica-de-privacidad/)
})
