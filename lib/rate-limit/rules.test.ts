import assert from "node:assert/strict"
import { test } from "node:test"
import { contactEntries, getClientIp, ipEntries } from "@/lib/rate-limit/rules"

const ipFrom = (init: Record<string, string>) => getClientIp(new Headers(init))
const contactKey = (raw: string) => contactEntries("reserva", [raw])[0]?.key

test("the client IP comes from the proxy headers; local and missing ones are ignored", () => {
  assert.equal(ipFrom({ "x-real-ip": "190.1.2.3" }), "190.1.2.3")
  assert.equal(ipFrom({ "x-forwarded-for": "190.1.2.3, 10.0.0.1" }), "190.1.2.3")
  assert.equal(ipFrom({ "x-real-ip": "::ffff:190.1.2.3" }), "190.1.2.3")
  assert.equal(ipFrom({ "x-forwarded-for": "::1" }), null)
  assert.equal(ipFrom({}), null)
  assert.deepEqual(ipEntries("chat", null), [])
})

test("an IPv6 visitor cannot escape the limit by changing the end of the address", () => {
  const a = ipFrom({ "x-real-ip": "2800:484:0a1b:2c00::1" })
  const b = ipFrom({ "x-real-ip": "2800:484:a1b:2c00:ffff:1:2:3" })
  assert.equal(a, b)
  assert.notEqual(a, ipFrom({ "x-real-ip": "2800:484:a1b:2c01::1" }))
})

test("variants of one inbox or phone share a key; different people do not", () => {
  assert.equal(contactKey("Ana.Paz+1@Gmail.com"), contactKey("anapaz@gmail.com"))
  assert.equal(contactKey("ana+x@correo.co"), contactKey("ana@correo.co"))
  assert.equal(contactKey("300 123 4567"), contactKey("+573001234567"))
  assert.notEqual(contactKey("ana@correo.co"), contactKey("luis@correo.co"))
  assert.equal(contactKey("@usuario_instagram"), undefined)
})

test("email and phone are counted apart, without duplicates and without plain text", () => {
  const entries = contactEntries("reserva", ["ana@correo.co", "ANA@correo.co", "3001234567", null])
  assert.equal(entries.length, 2)
  for (const { key } of entries) assert.match(key, /^[0-9a-f]{64}$/)
})

test("each form and each time window has its own counter", () => {
  const chat = ipEntries("chat", "190.1.2.3")
  assert.equal(chat.length, 2)
  assert.notEqual(chat[0].key, chat[1].key)
  assert.notEqual(ipEntries("reserva", "190.1.2.3")[0].key, ipEntries("respuesta", "190.1.2.3")[0].key)
})
