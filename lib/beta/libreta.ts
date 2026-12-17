import { gradeLevel } from "@/lib/grades"
import { MURO_ROUTES, getMuroRouteOptions, gradeRank, type MuroRouteMeta } from "@/lib/muro/routes"

/**
 * Libreta de escalada (Beta, system_architecture.md section 45). Pure: the page gives it what the
 * person marked and it answers what to show. Nothing here reads the database.
 */

export const LOG_STATUSES = ["done", "project"] as const
export type LogStatus = (typeof LOG_STATUSES)[number]

export type LogEntry = { routeId: string; status: LogStatus }

/** One line of the wall: a route, or one of the two lines of routes 14 and 15. */
export type Line = {
  /** "MBS07" or "MBS14-5.9": what is stored in `beta_climb_log.route_id`. */
  value: string
  baseId: MuroRouteMeta["id"]
  number: number
  grade: string
  /** Meters of the line, or null while the route has no height ("Por definir"). */
  meters: number | null
  /** The route is still a project of the team: nobody has freed it, so it cannot be marked as done. */
  open: boolean
}

/** "12m" → [12]; "8-16m" → [8, 16]; "Por definir" → []. */
function parseHeights(height: string): number[] {
  return [...height.matchAll(/\d+(?:[.,]\d+)?/g)].map(([value]) => Number(value.replace(",", ".")))
}

/** Every line of the wall, in the order of the routes. */
export function wallLines(routes: MuroRouteMeta[] = MURO_ROUTES): Line[] {
  return routes.flatMap((route) => {
    const heights = parseHeights(route.height)
    const grades = route.subLevels?.length ? route.subLevels : [route.level]
    return grades.map((grade, index) => ({
      value: route.subLevels?.length ? `${route.id}-${grade}` : route.id,
      baseId: route.id,
      number: route.number,
      grade,
      // Routes with two lines give the short height to the first one ("8-16m": 8 m and 16 m).
      meters: heights.length === 0 ? null : (heights[index] ?? heights.at(-1) ?? null),
      open: route.level === "Proyecto",
    }))
  })
}

export function isLogStatus(value: unknown): value is LogStatus {
  return (LOG_STATUSES as readonly unknown[]).includes(value)
}

/** The line a stored value points to; null if the wall no longer has it. */
export function findLine(value: string, lines: Line[] = wallLines()): Line | null {
  return lines.find((line) => line.value === value) ?? null
}

/** Can this line be marked with this status? A route that is still a project cannot be "done". */
export function canMark(value: string, status: LogStatus, lines: Line[] = wallLines()): boolean {
  const line = findLine(value, lines)
  return line !== null && !(status === "done" && line.open)
}

export const STAMPS = ["first", "five", "ten", "meters100", "easyAll", "hard", "twoLines"] as const
export type StampId = (typeof STAMPS)[number]
export type Stamp = { id: StampId; earned: boolean; have: number; need: number }

export type LogStats = {
  done: number
  projects: number
  meters: number
  hardest: string | null
  stamps: Stamp[]
}

/** Totals and stamps of what a person marked. Marks of lines that no longer exist are ignored. */
export function logStats(entries: LogEntry[], lines: Line[] = wallLines()): LogStats {
  const done = new Set(entries.filter((entry) => entry.status === "done").map((entry) => entry.routeId))
  const doneLines = lines.filter((line) => done.has(line.value) && !line.open)
  const projects = new Set(entries.filter((entry) => entry.status === "project").map((entry) => entry.routeId))
  const meters = doneLines.reduce((sum, line) => sum + (line.meters ?? 0), 0)

  const graded = doneLines
    .map((line) => ({ grade: line.grade, rank: gradeRank(line.grade) }))
    .filter((item): item is { grade: string; rank: number } => item.rank !== null)
    .sort((a, b) => b.rank - a.rank)

  const easy = lines.filter((line) => !line.open && gradeLevel(line.grade) === 1)
  const easyDone = easy.filter((line) => done.has(line.value)).length
  const hardDone = doneLines.filter((line) => gradeLevel(line.grade) === 3).length
  const pairs = new Map<string, number>()
  for (const line of lines) {
    if (line.value !== line.baseId && done.has(line.value)) pairs.set(line.baseId, (pairs.get(line.baseId) ?? 0) + 1)
  }
  const twoLines = Math.max(0, ...pairs.values())

  const stamp = (id: StampId, have: number, need: number): Stamp => ({ id, earned: have >= need, have: Math.min(have, need), need })
  return {
    done: doneLines.length,
    projects: lines.filter((line) => projects.has(line.value)).length,
    meters,
    hardest: graded[0]?.grade ?? null,
    stamps: [
      stamp("first", doneLines.length, 1),
      stamp("five", doneLines.length, 5),
      stamp("ten", doneLines.length, 10),
      stamp("meters100", meters, 100),
      stamp("easyAll", easyDone, Math.max(1, easy.length)),
      stamp("hard", hardDone, 1),
      stamp("twoLines", twoLines, 2),
    ],
  }
}

/** The routes to light up on the photo of the wall: any route with a line marked. */
export function litRoutes(entries: LogEntry[], routes: MuroRouteMeta[] = MURO_ROUTES): { id: string; number: number }[] {
  const marked = new Set(entries.map((entry) => entry.routeId.split("-")[0]))
  return routes.filter((route) => marked.has(route.id)).map(({ id, number }) => ({ id, number }))
}

/** Every value that can be stored: guards the action against made-up route ids. */
export const LINE_VALUES: readonly string[] = getMuroRouteOptions().map(({ value }) => value)
