import "server-only"
import { getUpcomingOccupancy } from "@/lib/reservas/occupancy"
import type { WeatherContext } from "./context"
import { addDays } from "./days"
import { listNights } from "./store"
import { checkNights, teamNights } from "./view"

const CHECKED_NIGHTS = 10

/** Nights with people, how close the forecast was and what is left to write down about yesterday. */
export async function getTeam({ state, today, days, t, f }: WeatherContext) {
  const [bookings, records] = await Promise.all([
    getUpcomingOccupancy(days.length + 1),
    state.persisted ? listNights(today, CHECKED_NIGHTS) : [],
  ])
  const yesterday = addDays(today, -1)
  return {
    nights: teamNights(days, bookings, t, f),
    checks: checkNights(records, f),
    yesterday: {
      date: yesterday,
      label: f.day(yesterday).short,
      observed: records.find(({ date }) => date === yesterday)?.observed ?? [],
    },
  }
}
