import { useTranslations } from "next-intl"
import { gradeLevel, GRADE_STYLES, levelMarks, type GradeLevel } from "@/lib/grades"
import { cn } from "@/lib/utils"

type Props = {
  /** Text shown: "5.10c", "5.9 / 5.11b", "V6", "Proyecto". */
  grade: string
  /** Level that sets the colour. Default: the level of `grade`. */
  level?: GradeLevel
  /** Also write the level name ("Avanzado") next to the grade. */
  showName?: boolean
  className?: string
}

/** Grade on its difficulty colour. The bars and the hidden name repeat the level for anyone who
 *  cannot tell the colours apart. Works in Server and Client Components. */
export function GradeBadge({ grade, level, showName = false, className }: Props) {
  const t = useTranslations("Grades")
  const resolved = level ?? gradeLevel(grade)
  const name = t(resolved === "project" ? "project" : `levels.${resolved}`)

  return (
    <span
      data-level={resolved}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-semibold leading-snug whitespace-nowrap",
        GRADE_STYLES[resolved].chip,
        className,
      )}
    >
      {grade}
      <span aria-hidden="true" className="text-[0.65em] tracking-[0.12em]">
        {levelMarks(resolved)}
      </span>
      {showName ? <span className="font-normal">{name}</span> : <span className="sr-only">{name}</span>}
    </span>
  )
}

/** Names of the five levels, for legends. */
export function GradeLegend({ className }: { className?: string }) {
  const t = useTranslations("Grades")
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground", className)}>
      {([1, 2, 3, 4, 5] as const).map((level) => (
        <li key={level} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cn("h-3.5 w-3.5 rounded-full border border-black/10", GRADE_STYLES[level].fill)}
          />
          {t(`levels.${level}`)}
        </li>
      ))}
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className={cn("h-3.5 w-3.5 rounded-full", GRADE_STYLES.project.fill)} />
        {t("project")}
      </li>
    </ul>
  )
}
