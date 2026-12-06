import assert from "node:assert/strict"
import { test } from "node:test"
import { colombianHolidays, isColombianHoliday, isWeekendOrHoliday } from "./colombia-holidays"

test("the 18 public holidays of 2026 in Colombia", () => {
  assert.deepEqual([...colombianHolidays(2026)].sort(), [
    "2026-01-01",
    "2026-01-12",
    "2026-03-23",
    "2026-04-02",
    "2026-04-03",
    "2026-05-01",
    "2026-05-18",
    "2026-06-08",
    "2026-06-15",
    "2026-06-29",
    "2026-07-20",
    "2026-08-07",
    "2026-08-17",
    "2026-10-12",
    "2026-11-02",
    "2026-11-16",
    "2026-12-08",
    "2026-12-25",
  ])
})

test("holidays that fall on Monday stay there; the rest move to Monday", () => {
  // 2027: Easter is March 28; January 6 is a Wednesday.
  assert.equal(isColombianHoliday("2027-01-11"), true)
  assert.equal(isColombianHoliday("2027-01-06"), false)
  assert.equal(isColombianHoliday("2027-03-25"), true) // Jueves Santo
  assert.equal(isColombianHoliday("2027-03-26"), true) // Viernes Santo
})

test("weekends and holidays count as weekend days", () => {
  assert.equal(isWeekendOrHoliday("2026-12-05"), true) // Saturday
  assert.equal(isWeekendOrHoliday("2026-12-06"), true) // Sunday
  assert.equal(isWeekendOrHoliday("2026-12-08"), true) // Tuesday, holiday
  assert.equal(isWeekendOrHoliday("2026-12-09"), false)
  assert.equal(isWeekendOrHoliday("no-date"), false)
})
