import { test } from "node:test"
import assert from "node:assert/strict"
import { resolveChatSession } from "./session"

const SECRET = "una-clave-de-prueba-bastante-larga"

test("a conversation continues only with the token the server signed", () => {
  const first = resolveChatSession(null, SECRET)
  assert.deepEqual(resolveChatSession(first.token, SECRET), first)

  // A bare id, a made-up signature or a token of another key start a new conversation.
  for (const token of [first.id, `${first.id}.falsa`, `otro.${first.token.split(".")[1]}`, "", "."]) {
    assert.notEqual(resolveChatSession(token, SECRET).id, first.id)
  }
  assert.notEqual(resolveChatSession(first.token, "otra-clave-distinta-y-larga").id, first.id)
  assert.ok(first.token.length <= 100)
})
