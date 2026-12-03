/** "5.9 / 5.11b" -> ["5.9", "5.11"]. Levels without a grade ("Proyecto") stay as they are. */
export function routeGrades(level: string): string[] {
  return level.match(/5\.\d+/g) ?? [level]
}
