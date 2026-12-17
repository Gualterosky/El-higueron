import type OpenAI from "openai"
import { z } from "zod"
import { CHAT_MODEL } from "@/lib/chat/openai"

/**
 * One question to the model that always answers with the shape of `schema` (section 44.6). Every
 * call has a maximum length, so nobody can make one answer expensive. Pure of Next.js.
 */

/** Official prices of gpt-6-luna, December 2026 (USD per million tokens). Only for the note on screen. */
const PRICE = { input: 0.1, cached: 0.01, output: 0.5 } as const

export type AiUsage = { input: number; output: number; usd: number }

export class AiError extends Error {
  constructor(readonly code: "failed" | "too_long", message: string) {
    super(message)
    this.name = "AiError"
  }
}

type Completions = Pick<OpenAI["chat"]["completions"], "create">
export type AiClient = { chat: { completions: Completions } }

export function usageCost(usage: OpenAI.CompletionUsage | undefined): AiUsage {
  const input = usage?.prompt_tokens ?? 0
  const cached = usage?.prompt_tokens_details?.cached_tokens ?? 0
  const output = usage?.completion_tokens ?? 0
  const usd = ((input - cached) * PRICE.input + cached * PRICE.cached + output * PRICE.output) / 1_000_000
  return { input, output, usd }
}

/** JSON schema in the form the API wants: closed objects and no extra keys. */
function toStrictSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _, ...json } = z.toJSONSchema(schema)
  return json
}

export async function askModel<T extends z.ZodType>(
  client: AiClient,
  input: {
    name: string
    schema: T
    /** The part that never changes goes first: the API charges it at a tenth when it repeats. */
    system: string
    user: OpenAI.Chat.Completions.ChatCompletionUserMessageParam["content"]
    maxTokens: number
  },
): Promise<{ data: z.output<T>; usage: AiUsage }> {
  const completion = await client.chat.completions.create(
    {
      model: CHAT_MODEL,
      reasoning_effort: "none",
      max_completion_tokens: input.maxTokens,
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: input.user },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: input.name, strict: true, schema: toStrictSchema(input.schema) },
      },
    },
    { timeout: 30_000, maxRetries: 0 },
  )
  const choice = completion.choices[0]
  if (choice?.finish_reason === "length") throw new AiError("too_long", `${input.name}: the answer was cut`)
  let parsed: unknown
  try {
    parsed = JSON.parse(choice?.message.content ?? "")
  } catch {
    throw new AiError("failed", `${input.name}: the answer is not JSON`)
  }
  const result = input.schema.safeParse(parsed)
  if (!result.success) throw new AiError("failed", `${input.name}: the answer has another shape`)
  return { data: result.data, usage: usageCost(completion.usage) }
}
