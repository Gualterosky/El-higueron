import { z } from "zod"
import { isClientNoise } from "@/lib/monitoring/event"
import { reportError } from "@/lib/monitoring/report"
import { isRateLimited } from "@/lib/rate-limit/guard"

const MAX_BODY = 8_000

const schema = z.object({
  scope: z.string().trim().min(1).max(80),
  message: z.string().trim().min(1).max(500),
  stack: z.string().max(3000).optional(),
  path: z.string().max(300).optional(),
})

const done = (status = 204) => new Response(null, { status })

/** Receives errors from the visitors' browsers. Answers nothing useful on purpose. */
export async function POST(request: Request) {
  // Only pages of this site. Another program can fake it, so there is a limit too.
  const origin = request.headers.get("origin")
  const host = request.headers.get("host")
  if (!origin || !host || !URL.canParse(origin) || new URL(origin).host !== host) return done(403)

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return done(413)
  const text = await request.text()
  if (text.length > MAX_BODY) return done(413)

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return done(400)
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return done(400)

  const { message, stack } = parsed.data
  if (isClientNoise(message, stack)) return done()
  if (await isRateLimited("error_navegador")) return done(429)

  reportError({ source: "client", ...parsed.data })
  return done()
}
