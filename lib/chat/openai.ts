import OpenAI from "openai"

/** Server-only: the model of Mr. Gaque and its client, for the public chat and the Beta pages. */

export const CHAT_MODEL = "gpt-6-luna"

// Reuse a single OpenAI client across requests instead of constructing one each time.
let openaiClient: OpenAI | null = null

/** null when OPENAI_API_KEY is not configured. */
export function getOpenAiClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey || apiKey.trim() === "") return null
  openaiClient ??= new OpenAI({ apiKey })
  return openaiClient
}
