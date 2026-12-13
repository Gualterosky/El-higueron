/**
 * One difficulty scale for the whole site (system_architecture.md, section 40).
 * Wall grades (5.9, 5.12b) and boulder grades (V0, V6) both map to a level 1-5; a route that is
 * still being opened ("Proyecto", "Por definir") is "project". The colours live in
 * app/globals.css (--grade-N); this file only decides which level a grade belongs to.
 */
import { routeGrades } from "@/lib/muro/route-grades"

export const DIFFICULTY_LEVELS = [1, 2, 3, 4, 5] as const
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number]
export type GradeLevel = DifficultyLevel | "project"

/** "5.10c" -> 2. Wall grades from 5.9 down are level 1 and from 5.13 up level 5. */
function wallLevel(grade: string): DifficultyLevel | null {
  const match = /^5\.(\d+)/.exec(grade.trim())
  if (!match) return null
  const minor = Number(match[1])
  if (minor <= 9) return 1
  if (minor >= 13) return 5
  return (minor - 8) as DifficultyLevel
}

/** "V6" -> 4. V0-V1 are level 1, V8 and up level 5. */
function boulderLevel(grade: string): DifficultyLevel | null {
  const match = /^V(\d+)/i.exec(grade.trim())
  if (!match) return null
  const v = Number(match[1])
  if (v >= 8) return 5
  return (Math.floor(v / 2) + 1) as DifficultyLevel
}

/** Level of one grade of either scale, or "project" when it is not a grade. */
export function gradeLevel(grade: string): GradeLevel {
  return wallLevel(grade) ?? boulderLevel(grade) ?? "project"
}

/** Level of a wall route's `level` text: "5.9 / 5.11b" takes the hardest of its lines. */
export function routeLevel(level: string): GradeLevel {
  const levels = routeGrades(level)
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
  4: { chip: "border-grade-4 bg-grade-4 text-grade-4-fg", fill: "bg-grade-4", ring: "ring-grade-4" },
  5: { chip: "border-grade-5 bg-grade-5 text-grade-5-fg", fill: "bg-grade-5", ring: "ring-grade-5" },
  project: {
    chip: "border-dashed border-grade-project-border bg-grade-project text-grade-project-fg",
    fill: "bg-grade-project border border-dashed border-grade-project-border",
    ring: "ring-grade-project-border",
  },
}
