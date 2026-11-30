import assert from "node:assert/strict"
import { test } from "node:test"
import { sendEmail } from "@/lib/email/resend"

test("Resend idempotency key is sent as a request header, not in the email body", async (t) => {
  const oldKey = process.env.RESEND_API_KEY
  let headers: Headers | null = null
  let payload: Record<string, unknown> | null = null
  t.mock.method(globalThis, "fetch", async (_input: RequestInfo | URL, options?: RequestInit) => {
    headers = new Headers(options?.headers)
    payload = JSON.parse(String(options?.body)) as Record<string, unknown>
    return new Response(JSON.stringify({ id: "email_123" }), {
      status: 200, headers: { "content-type": "application/json" },
    })
  })
  process.env.RESEND_API_KEY = "re_test_placeholder"
  try {
    assert.equal(await sendEmail({
      to: "guest@example.com", subject: "Test", html: "<p>Test</p>",
      idempotencyKey: "reservation:pre_customer",
    }), true)
    assert.equal((headers as Headers | null)?.get("Idempotency-Key"), "reservation:pre_customer")
    assert.equal((payload as Record<string, unknown> | null)?.idempotencyKey, undefined)
    assert.equal((payload as Record<string, unknown> | null)?.from, "El Higuerón <notificaciones@elhigueron.xyz>")
    assert.equal(await sendEmail({
      to: "guest@example.com", subject: "Test", html: "<p>Test</p>",
      from: "El Higuerón Reservas <reservas@elhigueron.xyz>",
    }), true)
    assert.equal((payload as Record<string, unknown> | null)?.from, "El Higuerón Reservas <reservas@elhigueron.xyz>")
  } finally {
    if (oldKey === undefined) delete process.env.RESEND_API_KEY
    else process.env.RESEND_API_KEY = oldKey
  }
})
