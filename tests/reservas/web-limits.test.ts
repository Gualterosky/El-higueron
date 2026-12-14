import "../helpers/env"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, beforeEach, test } from "node:test"
import { eq, sql } from "drizzle-orm"
import {
  campingNightOccupancy, reservation, reservationNotification, reservationStatusHistory, siteSettings,
} from "@/lib/db/schema"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Limits of a web request that claim_camping_nights enforces (migration 0053). */

let db: TestDb
let close: () => Promise<void>

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())

beforeEach(async () => {
  for (const table of [reservationNotification, reservationStatusHistory, reservation, campingNightOccupancy, siteSettings]) {
    await db.delete(table)
  }
  await db.insert(siteSettings).values({ id: "default", maxAdvanceDays: 30 })
})

const day = (offset: number) => new Date(Date.now() - 5 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10)

/** Saves a booking and claims its night as the web form or the backfill does. */
async function claim(input: { email?: string; phone?: string; arrival?: number; web?: boolean }) {
  const id = randomUUID()
  const arrival = input.arrival ?? 5
  await db.insert(reservation).values({
    id, type: "camping", name: "Ana", contactInfo: "x", numberOfPeople: 2,
    contactEmail: input.email ?? null, contactPhone: input.phone ?? null,
    entryPricePerPersonNight: (await db.select().from(siteSettings))[0].campingPrice,
    arrivalDate: day(arrival), departureDate: day(arrival + 1), nights: 1,
  })
  try {
    await db.execute(sql`select claim_camping_nights(${id}, ${input.web ?? true}::boolean)`)
    return { id, error: null }
  } catch (error) {
    await db.delete(reservation).where(eq(reservation.id, id))
    return { id, error: String((error as { cause?: unknown }).cause ?? error) }
  }
}

test("a second pending request of the same email or phone is refused", async () => {
  assert.equal((await claim({ email: "a@b.co", phone: "+573001112233" })).error, null)
  assert.match((await claim({ email: "a@b.co" })).error ?? "", /camping_pending_exists/)
  assert.match((await claim({ phone: "+573001112233" })).error ?? "", /camping_pending_exists/)
  assert.equal((await claim({ email: "other@b.co" })).error, null)
})

test("a confirmed or a finished booking does not block a new one", async () => {
  const first = await claim({ email: "a@b.co" })
  await db.update(reservation).set({ status: "confirmed" }).where(eq(reservation.id, first.id))
  assert.equal((await claim({ email: "a@b.co" })).error, null)
})

test("an arrival beyond the days ahead set in the panel is refused", async () => {
  assert.equal((await claim({ email: "a@b.co", arrival: 30 })).error, null)
  assert.match((await claim({ email: "c@b.co", arrival: 31 })).error ?? "", /camping_too_far_ahead/)
})

test("the backfill of old bookings skips both limits", async () => {
  assert.equal((await claim({ email: "a@b.co", web: false })).error, null)
  assert.equal((await claim({ email: "a@b.co", arrival: 90, web: false })).error, null)
})
