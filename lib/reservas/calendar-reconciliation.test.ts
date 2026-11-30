import assert from "node:assert/strict"
import { test } from "node:test"
import { reconcileCalendarJob } from "@/lib/reservas/calendar-reconciliation"

type State = {
  calendarEventId: string
  calendarSyncStatus: string
  status: "pending" | "cancelled"
}

test("a late create cannot leave a ghost event after cancellation reported 404", async () => {
  let current: State = { calendarEventId: "event1", calendarSyncStatus: "pending", status: "pending" }
  let eventExists = false
  const calls: string[] = []
  const run = () => reconcileCalendarJob(
    async () => ({ ...current }),
    async (booking) => {
      calls.push(booking.status)
      if (booking.status === "pending") {
        // Another worker already deleted a nonexistent event and marked cancelled as synced.
        current = { ...current, status: "cancelled", calendarSyncStatus: "ok" }
        eventExists = true // The older create finishes after the 404 delete.
      } else {
        eventExists = false
      }
    },
    async (booking) => booking.status === current.status &&
      booking.calendarSyncStatus === current.calendarSyncStatus,
    async () => assert.fail("No provider failure expected"),
  )
  await run()
  assert.deepEqual(calls, ["pending", "cancelled"])
  assert.equal(eventExists, false)
  await run()
  assert.deepEqual(calls, ["pending", "cancelled"])
})

test("failed credentials keep the reservation for a later retry", async () => {
  let current: State = { calendarEventId: "event2", calendarSyncStatus: "pending", status: "pending" }
  let attempts = 0
  const run = () => reconcileCalendarJob(
    async () => ({ ...current }),
    async () => {
      attempts++
      if (attempts === 1) throw new Error("calendar_http_403")
    },
    async () => { current = { ...current, calendarSyncStatus: "ok" }; return true },
    async (_booking, error) => {
      assert.match(String(error), /403/)
      current = { ...current, calendarSyncStatus: "failed" }
    },
  )
  await run()
  assert.equal(current.calendarSyncStatus, "failed")
  await run()
  assert.equal(current.calendarSyncStatus, "ok")
  assert.equal(attempts, 2)
})
