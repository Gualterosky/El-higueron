import assert from "node:assert/strict"
import { test } from "node:test"
import { isPhoneAccountEmail, phoneAccountEmail } from "./phone-account"

test("the technical email of a phone account is recognized", () => {
  assert.equal(phoneAccountEmail("573001234567"), "phone-573001234567@phone.elhigueron.xyz")
  assert.equal(isPhoneAccountEmail(phoneAccountEmail("573001234567")), true)
})

test("real emails are not hidden", () => {
  assert.equal(isPhoneAccountEmail("persona@gmail.com"), false)
  assert.equal(isPhoneAccountEmail("contacto@elhigueron.xyz"), false)
})
