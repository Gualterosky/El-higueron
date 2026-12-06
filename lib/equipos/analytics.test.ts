import assert from "node:assert/strict"
import test from "node:test"
import { compareItemCodes, durationDays } from "./analytics"

test("a rental returned the same evening in Bogotá lasts one day, not two", () => {
  // 2026-12-02 at 8 p.m. in Bogotá is already 2026-12-03 in UTC.
  assert.equal(durationDays("2026-12-02", new Date("2026-12-03T01:00:00.000Z")), 1)
  assert.equal(durationDays("2026-12-02", new Date("2026-12-03T15:00:00.000Z")), 1)
  assert.equal(durationDays("2026-12-02", new Date("2026-12-04T15:00:00.000Z")), 2)
})

test("item codes sort by their number, not as text", () => {
  const codes = ["EQ-1000", "EQ-999", "EQ-2", "EQ-10"]
  assert.deepEqual([...codes].sort(compareItemCodes), ["EQ-2", "EQ-10", "EQ-999", "EQ-1000"])
})
