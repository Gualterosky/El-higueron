/** Mingas del lugar (Beta, system_architecture.md section 45.10). Pure rules. */

export const MAX_TITLE_LENGTH = 80
export const MAX_NOTES_LENGTH = 300
export const MAX_MINGA_HOURS = 12
export const MAX_MINGA_CAPACITY = 60

export const isClockTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

export type MingaJoinRow = { userId: string; name: string; attended: boolean }

/** Places left in a minga; never negative. */
export const spotsLeft = (capacity: number, joined: number) => Math.max(0, capacity - joined)

/** Hours of each person: only the ones the team marked as attended count. Most hours first. */
export function hoursBoard(rows: { userId: string; name: string; hours: number; attended: boolean }[]): { userId: string; name: string; hours: number; mingas: number }[] {
  const totals = new Map<string, { userId: string; name: string; hours: number; mingas: number }>()
  for (const row of rows) {
    if (!row.attended) continue
    const entry = totals.get(row.userId) ?? { userId: row.userId, name: row.name, hours: 0, mingas: 0 }
    entry.hours += row.hours
    entry.mingas += 1
    totals.set(row.userId, entry)
  }
  return [...totals.values()].sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name))
}
