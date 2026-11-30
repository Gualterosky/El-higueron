/** Re-run a projection if its database status changed during the remote call. */
export async function reconcileCalendarJob<T extends { calendarEventId: string | null; calendarSyncStatus: string }>(
  read: () => Promise<T | null>,
  project: (booking: T) => Promise<void>,
  markSynced: (booking: T) => Promise<boolean>,
  markFailed: (booking: T, error: unknown) => Promise<void>,
): Promise<void> {
  let changedWhileSyncing = false
  for (let attempt = 0; attempt < 3; attempt++) {
    const booking = await read()
    if (!booking?.calendarEventId || (booking.calendarSyncStatus === "ok" && !changedWhileSyncing)) return
    try {
      await project(booking)
      if (await markSynced(booking)) return
      // A cancellation worker could have marked "ok" after a 404 delete,
      // before this worker's slower create materialized the event.
      changedWhileSyncing = true
    } catch (error) {
      await markFailed(booking, error)
      return
    }
  }
}
