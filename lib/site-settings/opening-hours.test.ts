import assert from "node:assert/strict"
import { test } from "node:test"
import { DEFAULT_OPENING_HOURS, formatTime, isOpeningHours, isTime } from "@/lib/site-settings/types"

test("only HH:MM times in 24 h are valid", () => {
  assert.equal(isTime("07:00"), true)
  assert.equal(isTime("23:59"), true)
  assert.equal(isTime("7:00"), false)
  assert.equal(isTime("24:00"), false)
  assert.equal(isTime("07:60"), false)
  assert.equal(isTime(700), false)
})

test("each day must open before it closes", () => {
  assert.equal(isOpeningHours(DEFAULT_OPENING_HOURS), true)
  assert.equal(isOpeningHours({ ...DEFAULT_OPENING_HOURS, weekends: { open: "18:00", close: "07:00" } }), false)
  assert.equal(isOpeningHours({ ...DEFAULT_OPENING_HOURS, weekdays: { open: "07:00", close: "07:00" } }), false)
  assert.equal(isOpeningHours({ weekdays: DEFAULT_OPENING_HOURS.weekdays }), false)
  assert.equal(isOpeningHours(null), false)
})

test("times read as 12 h in each language", () => {
  assert.match(formatTime("07:00", "es"), /^7:00\sa\.\s?m\.$/)
  assert.match(formatTime("17:30", "es"), /^5:30\sp\.\s?m\.$/)
  assert.match(formatTime("18:00", "en"), /^6:00\sPM$/)
})
