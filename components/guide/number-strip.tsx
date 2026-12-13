import { ArrowLeft, ArrowRight } from "lucide-react"
import { Link } from "@/i18n/navigation"
import { GRADE_STYLES, type GradeLevel } from "@/lib/grades"
import { cn } from "@/lib/utils"

export type StripItem = {
  id: string
  number: number
  href: string
  /** Name read by screen readers and shown as the tooltip. */
  name: string
  level: GradeLevel
}

type Props = {
  items: StripItem[]
  currentId: string
  label: string
  prevLabel: string
  nextLabel: string
}

/** Row of numbered squares, each on its difficulty colour, plus previous / next with their
 *  names. Jump between the routes of the wall or the blocks of the boulder zone. */
export function NumberStrip({ items, currentId, label, prevLabel, nextLabel }: Props) {
  const index = items.findIndex((item) => item.id === currentId)
  const prev = index > 0 ? items[index - 1] : null
  const next = index >= 0 && index < items.length - 1 ? items[index + 1] : null

  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => {
          const current = item.id === currentId
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                title={item.name}
                aria-label={`${item.number}. ${item.name}`}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl border text-sm font-semibold transition-transform hover:-translate-y-0.5 motion-reduce:transform-none",
                  current ? "border-forest bg-forest text-white" : GRADE_STYLES[item.level].chip,
                )}
              >
                {item.number}
              </Link>
            </li>
          )
        })}
      </ul>

      <div className="mt-6 flex flex-wrap justify-between gap-3">
        {prev ? (
          <Link
            href={prev.href}
            className="group flex min-w-56 items-center gap-3 rounded-xl border border-border bg-card px-5 py-4 transition-colors hover:border-forest"
          >
            <ArrowLeft aria-hidden="true" className="h-5 w-5 text-forest transition-transform group-hover:-translate-x-1 motion-reduce:transform-none" />
            <span>
              <span className="block text-xs text-muted-foreground">{prevLabel}</span>
              <span className="font-title text-xl text-forest">{prev.name}</span>
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={next.href}
            className="group flex min-w-56 items-center justify-end gap-3 rounded-xl border border-border bg-card px-5 py-4 text-right transition-colors hover:border-forest"
          >
            <span>
              <span className="block text-xs text-muted-foreground">{nextLabel}</span>
              <span className="font-title text-xl text-forest">{next.name}</span>
            </span>
            <ArrowRight aria-hidden="true" className="h-5 w-5 text-forest transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
          </Link>
        ) : (
          <span />
        )}
      </div>
    </nav>
  )
}
