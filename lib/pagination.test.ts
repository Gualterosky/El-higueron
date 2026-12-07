import assert from "node:assert/strict"
import { test } from "node:test"
import { loadPage, pageCount, pageItems, parsePage } from "@/lib/pagination"

test("a page typed in the address that is not a whole number from 1 is page 1", () => {
  assert.equal(parsePage("3"), 3)
  assert.equal(parsePage(["4", "5"]), 4)
  for (const value of [undefined, "", "0", "-2", "2.5", "abc", "1e3", "9999999"]) {
    assert.equal(parsePage(value), 1, String(value))
  }
})

test("there is always at least one page", () => {
  assert.equal(pageCount(0, 50), 1)
  assert.equal(pageCount(50, 50), 1)
  assert.equal(pageCount(51, 50), 2)
})

test("page buttons show the first, the last and two around the current one", () => {
  assert.deepEqual(pageItems(1, 1), [1])
  assert.deepEqual(pageItems(1, 4), [1, 2, 3, 4])
  assert.deepEqual(pageItems(1, 10), [1, 2, 3, "gap", 10])
  assert.deepEqual(pageItems(6, 12), [1, "gap", 4, 5, 6, 7, 8, "gap", 12])
  assert.deepEqual(pageItems(10, 10), [1, "gap", 8, 9, 10])
})

test("a page past the end shows the last page, and an empty list loads no rows", async () => {
  const calls: [number, number][] = []
  const rows = (limit: number, offset: number) => {
    calls.push([limit, offset])
    return Promise.resolve(["row"])
  }

  const past = await loadPage(9, async () => 120, rows, 50)
  assert.equal(past.page, 3)
  assert.deepEqual(calls.at(-1), [50, 100])

  const empty = await loadPage(2, async () => 0, rows, 50)
  assert.deepEqual(empty, { rows: [], total: 0, page: 1, pageSize: 50 })
  assert.equal(calls.length, 1)
})
