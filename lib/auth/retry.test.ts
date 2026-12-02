import assert from "node:assert/strict"
import { test } from "node:test"
import { readWithRetry } from "@/lib/auth/retry"

/** Fails the first `failures` times, then answers. */
function flaky(failures: number) {
  let calls = 0
  return {
    read: async () => {
      calls += 1
      if (calls <= failures) throw new Error("fetch failed")
      return "session"
    },
    calls: () => calls,
  }
}

test("a working read runs only once", async () => {
  const source = flaky(0)
  assert.deepEqual(await readWithRetry(source.read, { delayMs: 0 }), { ok: true, value: "session" })
  assert.equal(source.calls(), 1)
})

test("a short failure is recovered by the second try", async () => {
  const source = flaky(1)
  assert.deepEqual(await readWithRetry(source.read, { delayMs: 0 }), { ok: true, value: "session" })
  assert.equal(source.calls(), 2)
})

test("a long failure is reported, not mistaken for an empty answer", async () => {
  const source = flaky(5)
  const result = await readWithRetry(source.read, { delayMs: 0 })
  assert.equal(result.ok, false)
  assert.equal(source.calls(), 2)
})

test("having no session is an answer, not a failure", async () => {
  assert.deepEqual(await readWithRetry(async () => null, { delayMs: 0 }), { ok: true, value: null })
})

test("errors that are not failures pass through without a second try", async () => {
  const source = flaky(5)
  const rethrow = (error: unknown) => {
    throw error
  }
  await assert.rejects(readWithRetry(source.read, { delayMs: 0, rethrow }))
  assert.equal(source.calls(), 1)
})
