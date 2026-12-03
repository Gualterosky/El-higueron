import assert from "node:assert/strict"
import { test } from "node:test"
import { inspect } from "node:util"
import { installSafeConsole } from "@/lib/monitoring/console"
import { buildErrorEvent, fromConsoleArgs, isClientNoise, shouldRecord, type ErrorEventInput } from "@/lib/monitoring/event"
import { redactPath, redactText, redactValue } from "@/lib/monitoring/redact"

const PRIVATE: [string, string][] = [
  ["email", "ana.paz+1@gmail.com"],
  ["email in a URL", "ana%40gmail.com"],
  ["phone", "+57 300 123 4567"],
  ["phone without prefix", "3001234567"],
  ["phone with dashes", "300-123-4567"],
  ["database password", "postgresql://dueno:ClaveSecreta9@ep-x.neon.tech/db"],
  ["bearer", "Bearer abc123def456ghi789"],
  ["OpenAI key", "sk-proj-abcdefghijklmnop1234"],
  ["Resend key", "re_AbCdEfGh1234567890"],
  ["token", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcDEF123"],
  ["JSON password", '{"password":"MiClave 123"}'],
  ["password with =", "password=MiClave123&x=1"],
  ["Spanish password", "contraseña: MiClave123"],
  ["cookie", '"cookie": "session=abc"'],
  ["IP", "203.0.113.45"],
]

const SECRETS = /ana\.paz|ana%40|300.?123.?4567|ClaveSecreta9|abc123def|proj-abcdef|AbCdEfGh|eyJhbGci|MiClave|session=abc|203\.0\.113/

test("removes every kind of private data", () => {
  for (const [name, value] of PRIVATE) {
    const result = redactText(`antes ${value} después`)
    assert.ok(!SECRETS.test(result), `${name}: ${result}`)
    assert.ok(result.startsWith("antes ") && result.includes("después"), `${name}: ${result}`)
  }
})

test("keeps what is needed to understand an error", () => {
  for (const text of [
    "[reservas] submitReservationAction failed:",
    "camping_capacity_exceeded (P0001)",
    "duplicate key value violates unique constraint \"user_email_unique\"",
    "at readSession (lib/auth/session.ts:84:12)",
    "next 16.5.0, 2026-12-02T20:15:00.000Z, calendar_http_404",
    "0b7c6c1e-3f0a-4a55-9d0e-2b1f7f0c9a11",
  ]) {
    assert.equal(redactText(text), text)
  }
})

test("cleans errors with causes, objects and circular values without failing", () => {
  const error = new Error("no existe ana.paz+1@gmail.com", { cause: new Error("password=MiClave123") })
  const circular: Record<string, unknown> = { email: "ana.paz+1@gmail.com", nested: { phone: "3001234567", ok: 1 } }
  circular.self = circular
  const output = inspect([redactValue(error), redactValue(circular)], { depth: 10 })
  assert.ok(!SECRETS.test(output), output)
  assert.ok(output.includes("ok: 1"))
})

test("a very long text stays short and fast", () => {
  const start = Date.now()
  assert.ok(redactText("a@".repeat(500_000)).length <= 4001)
  assert.ok(redactText(`${"1 ".repeat(200_000)}`).length <= 4001)
  assert.ok(redactText(`password: "${"x".repeat(500_000)}`).length <= 4001)
  assert.ok(Date.now() - start < 1500)
})

test("a path loses its query", () => {
  assert.equal(redactPath("/es/login?next=/admin&token=abc#x"), "/es/login")
})

test("the same error with other ids has the same fingerprint", () => {
  const make = (message: string) => buildErrorEvent({ source: "server", scope: "reservas", message }).fingerprint
  assert.equal(
    make("notification failed: 0b7c6c1e-3f0a-4a55-9d0e-2b1f7f0c9a11 after 120 ms"),
    make("notification failed: 5d8a2b90-1111-4c22-8f33-aaaaaaaaaaaa after 7 ms"),
  )
  assert.notEqual(make("notification failed"), make("calendar failed"))
})

test("console.error becomes an event with its area", () => {
  const input = fromConsoleArgs(["[reservas] submit failed:", new TypeError("fetch failed")])
  assert.equal(input.scope, "reservas")
  assert.match(input.message, /submit failed: TypeError: fetch failed/)
  assert.ok(input.stack)
  assert.equal(fromConsoleArgs(["algo falló"]).scope, "server")
})

test("the safe console hides data, reports each error once and never breaks", () => {
  const lines: unknown[][] = []
  const reports: ErrorEventInput[] = []
  const target = { error: (...args: unknown[]) => void lines.push(args), warn: (...args: unknown[]) => void lines.push(args) }
  installSafeConsole(target, (input) => {
    reports.push(input)
    target.error("[monitoring] an error while reporting")
    throw new Error("the report failed")
  })
  installSafeConsole(target, () => assert.fail("installed twice"))

  const error = new Error("correo ana.paz+1@gmail.com")
  target.error("[users] failed:", error)
  target.error("[users] failed again:", error)
  target.warn("[phone] 3001234567", { code: "123456", phoneNumber: "+573001234567" })

  assert.equal(reports.length, 1)
  const output = inspect(lines, { depth: 8 })
  assert.ok(!SECRETS.test(output) && !output.includes("123456"), output)
})

test("only the published site records errors", () => {
  const error = { message: "[reservas] submit failed" }
  assert.ok(shouldRecord(error, { VERCEL_ENV: "production" }))
  assert.ok(!shouldRecord(error, {}))
  assert.ok(!shouldRecord(error, { VERCEL_ENV: "preview" }))
  assert.ok(!shouldRecord(error, { VERCEL_ENV: "production", NEXT_PHASE: "phase-production-build" }))
})

test("ignores the notices of Node but keeps its real problems", () => {
  const env = { VERCEL_ENV: "production" }
  assert.ok(!shouldRecord({ message: "(node:8) ExperimentalWarning: vm.X is experimental" }, env))
  assert.ok(!shouldRecord({ message: "(node:4) [DEP0040] DeprecationWarning: punycode" }, env))
  assert.ok(shouldRecord({ message: "(node:4) MaxListenersExceededWarning: possible leak" }, env))
})

test("removes terminal colors from the message", () => {
  const { message } = buildErrorEvent({ source: "server", scope: "x", message: "[31m[1mfalla[22m[39m [1m]" })
  assert.equal(message, "falla [1m]")
})

test("ignores browser noise", () => {
  assert.ok(isClientNoise("Script error."))
  assert.ok(isClientNoise("x", "at chrome-extension://abc/content.js:1:1"))
  assert.ok(!isClientNoise("TypeError: Cannot read properties of undefined (reading 'map')"))
})
