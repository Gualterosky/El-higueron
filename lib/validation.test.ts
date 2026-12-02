import assert from "node:assert/strict"
import { test } from "node:test"
import { z } from "zod"
import { boundedArray } from "@/lib/validation"

const list = boundedArray(z.string().max(5), 3)

test("accepts a list within its limits and checks each item", () => {
  assert.deepEqual(list.parse(["a", "b"]), ["a", "b"])
  assert.equal(list.safeParse(["a", 1]).success, false)
  assert.equal(list.safeParse(["demasiado largo"]).success, false)
  assert.equal(list.safeParse("abc").success, false)
  assert.equal(boundedArray(z.string(), 3, 1).safeParse([]).success, false)
  assert.deepEqual(list.default([]).parse(undefined), [])
})

test("rejects a huge list without reviewing its items", () => {
  let reviewed = 0
  const counting = boundedArray(z.string().refine(() => { reviewed += 1; return false }), 3)
  const result = counting.safeParse(Array.from({ length: 100_000 }, () => "x"))
  assert.equal(result.success, false)
  assert.equal(reviewed, 0)
  assert.equal(result.error?.issues.length, 1)
})
