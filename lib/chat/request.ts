import type { ChatLocale } from "@/lib/chat/types"

export const MAX_MESSAGE_LENGTH = 2000
export const MAX_HISTORY_MESSAGES = 20
/** Fits a full history as the widget sends it (20 × 2000 characters) with room to spare. */
export const MAX_BODY_BYTES = 200_000

export type ChatHistoryMessage = { role: "user" | "assistant"; content: string }

type ValidationError = "invalidRequest" | "privacyRequired" | "invalidMessage" | "tooLong"

export type ChatRequestResult =
  | { ok: false; locale: ChatLocale; error: ValidationError; status: number }
  | {
      ok: true
      locale: ChatLocale
      message: string
      history: ChatHistoryMessage[]
      /** Signed id of the conversation, as the server gave it (lib/chat/session.ts). */
      sessionToken: string | null
    }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function validateChatRequest(body: unknown): ChatRequestResult {
  const locale: ChatLocale = isRecord(body) && body.locale === "en" ? "en" : "es"
  if (!isRecord(body)) return { ok: false, locale, error: "invalidRequest", status: 400 }
  if (body.privacyConsent !== true) {
    return { ok: false, locale, error: "privacyRequired", status: 400 }
  }
  if (typeof body.message !== "string" || !body.message.trim()) {
    return { ok: false, locale, error: "invalidMessage", status: 400 }
  }
  if (body.message.length > MAX_MESSAGE_LENGTH) {
    return { ok: false, locale, error: "tooLong", status: 413 }
  }

  const history: ChatHistoryMessage[] = []
  if (Array.isArray(body.history)) {
    for (const entry of body.history.slice(-MAX_HISTORY_MESSAGES)) {
      if (!isRecord(entry)) continue
      const role =
        entry.role === "model" || entry.role === "assistant"
          ? "assistant"
          : entry.role === "user"
            ? "user"
            : null
      if (!role) continue

      const part = Array.isArray(entry.parts) ? entry.parts[0] : null
      const content = isRecord(part) && typeof part.text === "string"
        ? part.text
        : entry.content
      if (typeof content !== "string" || !content.trim()) continue
      history.push({ role, content: content.slice(0, MAX_MESSAGE_LENGTH) })
    }
  }

  const sessionToken =
    typeof body.sessionToken === "string" && body.sessionToken.length <= 100 ? body.sessionToken || null : null

  return { ok: true, locale, message: body.message.trim(), history, sessionToken }
}
