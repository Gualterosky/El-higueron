import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { isCronRequest } from "@/lib/cron/authorize"

const before = process.env.CRON_SECRET
afterEach(() => {
  if (before === undefined) delete process.env.CRON_SECRET
  else process.env.CRON_SECRET = before
})
const call = (authorization?: string) =>
  isCronRequest(new Headers(authorization === undefined ? {} : { authorization }))

test("only the exact secret is accepted", () => {
  process.env.CRON_SECRET = "secreto-de-prueba"
  assert.equal(call("Bearer secreto-de-prueba"), true)
  for (const bad of [undefined, "", "Bearer ", "Bearer secreto-de-pruebA", "Bearer secreto-de-prueba2"]) {
    assert.equal(call(bad), false)
  }
})

test("without a secret everything is refused", () => {
  delete process.env.CRON_SECRET
  assert.equal(call(), false)
  assert.equal(call("Bearer "), false)
})
