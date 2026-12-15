import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"

/**
 * The id of a chat conversation is chosen by the server, never by the browser. The browser
 * keeps a signed token ("id.signature") and sends it back: without a valid signature nobody
 * can add messages to a conversation, even knowing its id.
 */

const sign = (id: string, secret: string) => createHmac("sha256", secret).update(`chat:${id}`).digest("base64url")

/** The conversation of the token, or a new one when there is none or it is not ours. */
export function resolveChatSession(
  token: string | null,
  secret = process.env.BETTER_AUTH_SECRET,
): { id: string; token: string } {
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set")
  if (token) {
    const [id, signature] = token.split(".")
    const given = Buffer.from(signature ?? "")
    const expected = Buffer.from(sign(id, secret))
    if (id && given.length === expected.length && timingSafeEqual(given, expected)) return { id, token }
  }
  const id = randomUUID()
  return { id, token: `${id}.${sign(id, secret)}` }
}
