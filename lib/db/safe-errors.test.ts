import assert from "node:assert/strict"
import { test } from "node:test"
import { inspect } from "node:util"
import { neon, neonConfig } from "@neondatabase/serverless"
import { eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/neon-http"
import { session } from "@/lib/db/schema"
import { withSafeErrors } from "@/lib/db/safe-errors"

const SECRET = "token-secreto-123"
const db = withSafeErrors(drizzle(neon("postgresql://user:pass@ep-prueba.invalid/db"), { schema: { session } }))

/** Every request answers with this Postgres error, or with a connection failure. */
function answerWith(body: Record<string, string> | null) {
  neonConfig.fetchFunction = async () => {
    if (!body) throw new TypeError("fetch failed", { cause: Object.assign(new Error("reset"), { code: "ECONNRESET" }) })
    return new Response(JSON.stringify(body), { status: 400 })
  }
}

async function failure(run: () => PromiseLike<unknown>): Promise<Error & { cause?: { code?: string } }> {
  try {
    await run()
  } catch (error) {
    return error as Error & { cause?: { code?: string } }
  }
  throw new Error("the query should have failed")
}

const everything = (error: Error) =>
  [inspect(error, { depth: 10, showHidden: true }), error.message, error.stack, JSON.stringify(error)].join("\n")

const duplicate = {
  message: 'duplicate key value violates unique constraint "session_token_unique"',
  code: "23505",
  detail: `Key (token)=(${SECRET}) already exists.`,
  constraint: "session_token_unique",
}

const queries: Record<string, () => PromiseLike<unknown>> = {
  select: () => db.select().from(session).where(eq(session.token, SECRET)),
  relational: () => db.query.session.findFirst({ where: eq(session.token, SECRET) }),
  update: () => db.update(session).set({ userAgent: SECRET }).where(eq(session.token, SECRET)),
  delete: () => db.delete(session).where(eq(session.token, SECRET)).returning(),
  execute: () => db.execute(sql`select ${SECRET}`),
  batch: () => db.batch([db.delete(session).where(eq(session.token, SECRET))]),
}

for (const [name, run] of Object.entries(queries)) {
  test(`${name}: a failed connection hides the values and says why`, async () => {
    answerWith(null)
    const error = await failure(run)
    assert.ok(!everything(error).includes(SECRET))
    assert.match(everything(error), /fetch failed/)
  })

  test(`${name}: a database error hides the values and keeps its code`, async () => {
    answerWith(duplicate)
    const error = await failure(run)
    assert.ok(!everything(error).includes(SECRET))
    assert.match(everything(error), /23505/)
    assert.match(everything(error), /session_token_unique/)
  })
}

test("the message says the cause and the network code", async () => {
  answerWith(null)
  const error = await failure(queries.select)
  assert.match(error.message, /cause: .*fetch failed.*ECONNRESET/)
  assert.match(error.message, /params: <hidden>/)
})

test("the original error stays in `cause` for the code that checks it", async () => {
  answerWith(duplicate)
  assert.equal((await failure(queries.select)).cause?.code, "23505")
})

test("a wrong value is hidden from the Postgres message", async () => {
  answerWith({ message: `invalid input syntax for type uuid: "${SECRET}"`, code: "22P02" })
  for (const run of [queries.select, queries.batch]) {
    const error = await failure(run)
    assert.ok(!everything(error).includes(SECRET))
    assert.match(everything(error), /invalid input syntax/)
  }
})
