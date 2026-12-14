import assert from "node:assert/strict"
import test from "node:test"
import { isSameOrigin, readTextUpTo } from "./request"

const request = (headers: Record<string, string>, body?: string) =>
  new Request("https://elhigueron.xyz/api/chat", { method: "POST", headers, body })

test("only a page of the same host passes the origin check", () => {
  const host = "elhigueron.xyz"
  assert.equal(isSameOrigin(request({ origin: "https://elhigueron.xyz", host })), true)
  assert.equal(isSameOrigin(request({ origin: "https://other.example", host })), false)
  assert.equal(isSameOrigin(request({ origin: "null", host })), false)
  assert.equal(isSameOrigin(request({ host })), false)
})

test("a body over the limit is refused, counted in bytes", async () => {
  assert.equal(await readTextUpTo(request({}, "hola"), 4), "hola")
  assert.equal(await readTextUpTo(request({}, "holas"), 4), null)
  assert.equal(await readTextUpTo(request({}, "ññ"), 3), null)
  assert.equal(await readTextUpTo(request({ "content-length": "999" }, "a"), 10), null)
  assert.equal(await readTextUpTo(request({}), 10), "")
})
