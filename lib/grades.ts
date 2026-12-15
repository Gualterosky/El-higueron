/**
 * One difficulty scale for the whole site (system_architecture.md, section 40).
 * Wall grades (5.9, 5.12b) and boulder grades (V0, V6) both map to a level 1-3; a route that is
 * still being opened ("Proyecto", "Por definir") is "project". The colours live in
 * app/globals.css (--grade-N); this file only decides which level a grade belongs to.
 */

export const DIFFICULTY_LEVELS = [1, 2, 3] as const
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number]
export type GradeLevel = DifficultyLevel | "project"

/** "5.10c" -> 2. Wall grades up to 5.10a are level 1 (yellow in the owner's topo, "nivel fácil")
 *  and from 5.12 up level 3 (red, "nivel difícil"). */
function wallLevel(grade: string): DifficultyLevel | null {
  const match = /^5\.(\d+)([a-d])?/i.exec(grade.trim())
  if (!match) return null
  const minor = Number(match[1])
  if (minor <= 9 || (minor === 10 && match[2]?.toLowerCase() === "a")) return 1
  return minor >= 12 ? 3 : 2
}

/** "V6" -> 3. V0-V1 are level 1, V6 and up level 3. */
function boulderLevel(grade: string): DifficultyLevel | null {
  const match = /^V(\d+)/i.exec(grade.trim())
  if (!match) return null
  const v = Number(match[1])
  if (v <= 1) return 1
  return v >= 6 ? 3 : 2
}

/** Level of one grade of either scale, or "project" when it is not a grade. */
export function gradeLevel(grade: string): GradeLevel {
  return wallLevel(grade) ?? boulderLevel(grade) ?? "project"
}

/** Level of a wall route's `level` text: "5.9 / 5.11b" takes the hardest of its lines. */
export function routeLevel(level: string): GradeLevel {
  const levels = level
    .split("/")
    .map(gradeLevel)
    .filter((value): value is DifficultyLevel => value !== "project")
  return levels.length > 0 ? (Math.max(...levels) as DifficultyLevel) : "project"
}

/** Level of the hardest problem of a boulder, given its problems' grades. */
export function hardestLevel(grades: string[]): GradeLevel {
  const levels = grades.map(gradeLevel).filter((value): value is DifficultyLevel => value !== "project")
  return levels.length > 0 ? (Math.max(...levels) as DifficultyLevel) : "project"
}

/** Bars repeated next to the colour so the level is also readable without colour. */
export function levelMarks(level: GradeLevel): string {
  return level === "project" ? "–" : "▮".repeat(level)
}

/** Full class names (Tailwind only keeps classes it can read whole). */
export const GRADE_STYLES: Record<GradeLevel, { chip: string; fill: string; ring: string }> = {
  1: { chip: "border-grade-1 bg-grade-1 text-grade-1-fg", fill: "bg-grade-1", ring: "ring-grade-1" },
  2: { chip: "border-grade-2 bg-grade-2 text-grade-2-fg", fill: "bg-grade-2", ring: "ring-grade-2" },
  3: { chip: "border-grade-3 bg-grade-3 text-grade-3-fg", fill: "bg-grade-3", ring: "ring-grade-3" },
  project: {
    chip: "border-grade-project-border bg-grade-project text-grade-project-fg",
    fill: "bg-grade-project border border-grade-project-border",
    ring: "ring-grade-project-border",
  },
}
