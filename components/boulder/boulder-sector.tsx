"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { ArrowRight } from "lucide-react"
import { GradeBadge } from "@/components/grades/grade-badge"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { gradeLevel, GRADE_STYLES } from "@/lib/grades"
import { cn } from "@/lib/utils"

export type SectorProblem = {
  id: string
  name: string
  /** Grade as written: "V4". */
  grade: string
}

export type SectorBlock = {
  id: string
  number: number
  name: string
  problems: SectorProblem[]
}

/** Where each block is DRAWN on the made-up map, in % of its width and height. It says nothing
 *  about where the blocks really are (system_architecture.md, section 40). */
const PIN_POSITIONS = [
  { x: 18, y: 62 },
  { x: 42, y: 30 },
  { x: 62, y: 72 },
  { x: 82, y: 40 },
] as const

const GRADE_NUMBERS = Array.from({ length: 9 }, (_, v) => v)

function gradeNumber(grade: string) {
  return Number.parseInt(grade.replace(/\D/g, ""), 10)
}

/** The boulder sector at a glance: a made-up map with the four blocks and the V0-V8 scale with one
 *  dot per problem. Both are linked: choosing a block or a problem marks it in the other, and the
 *  card shows what it holds. */
export function BoulderSector({ blocks }: { blocks: SectorBlock[] }) {
  const t = useTranslations("BoulderSector")
  const [blockIndex, setBlockIndex] = useState(blocks.length - 1)
  const [problemId, setProblemId] = useState<string | null>(null)
  const block = blocks[blockIndex]

  const dots = blocks.flatMap((item, index) =>
    item.problems.map((problem) => ({ ...problem, blockIndex: index, blockNumber: item.number })),
  )

  function pickBlock(index: number) {
    setBlockIndex(index)
    setProblemId(null)
  }

  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="relative h-[22rem] overflow-hidden rounded-2xl bg-[#dfe5cf] sm:h-[26rem]">
          <svg
            aria-hidden="true"
            viewBox="0 0 600 420"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <path d="M-10 330 C120 300 200 360 320 320 S520 250 620 270" stroke="#c9b48c" strokeWidth={14} fill="none" strokeLinecap="round" />
            <path d="M-10 330 C120 300 200 360 320 320 S520 250 620 270" stroke="#e8dcc2" strokeWidth={8} fill="none" strokeDasharray="2 10" strokeLinecap="round" />
            <circle cx={70} cy={80} r={46} fill="#b9c8a4" />
            <circle cx={130} cy={60} r={36} fill="#aebf98" />
            <circle cx={520} cy={90} r={52} fill="#b9c8a4" />
            <circle cx={300} cy={190} r={40} fill="#c4d1b0" />
            <circle cx={460} cy={380} r={48} fill="#aebf98" />
            <circle cx={90} cy={400} r={40} fill="#b9c8a4" />
          </svg>
          <p className="absolute bottom-2.5 left-4 right-4 text-xs text-forest/80">{t("mapNote")}</p>
          {blocks.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={index === blockIndex}
              aria-label={t("pinAria", { number: item.number, name: item.name })}
              onClick={() => pickBlock(index)}
              className={cn(
                "absolute flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[1.25rem] border-[3px] border-white text-2xl text-white shadow-lg transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest motion-reduce:transition-none sm:h-16 sm:w-16",
                index === blockIndex ? "scale-110 bg-orange" : "bg-forest hover:scale-105",
              )}
              style={{ left: `${PIN_POSITIONS[index % PIN_POSITIONS.length].x}%`, top: `${PIN_POSITIONS[index % PIN_POSITIONS.length].y}%` }}
            >
              <span className="font-title">{item.number}</span>
            </button>
          ))}
        </div>

        <aside role="status" aria-live="polite" className="flex flex-col gap-3 rounded-2xl bg-forest p-6 text-white">
          <p className="text-sm text-white/75">{t("blockOf", { number: block.number, total: blocks.length })}</p>
          <p className="font-title text-3xl leading-tight">{block.name}</p>
          <ul className="mt-1 border-t border-white/25">
            {block.problems.map((problem) => (
              <li
                key={problem.id}
                className={cn(
                  "flex items-center justify-between gap-3 border-b border-white/15 py-2.5",
                  problem.id === problemId && "font-semibold",
                )}
              >
                <span>{problem.name}</span>
                <GradeBadge grade={problem.grade} className="px-2 py-0 text-xs" />
              </li>
            ))}
          </ul>
          <Button asChild className="mt-auto bg-orange text-white hover:bg-orange-dark">
            <Link href={`/boulder/${block.id}`}>
              {t("seeBlock")}
              <ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </aside>
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <p className="mb-4 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{t("scaleTitle")}</p>
        <ol className="grid grid-cols-9 items-end gap-1 sm:gap-2">
          {GRADE_NUMBERS.map((v) => {
            const items = dots.filter((dot) => gradeNumber(dot.grade) === v)
            const level = gradeLevel(`V${v}`)
            return (
              <li key={v} className="flex flex-col items-center gap-1.5">
                <div className="flex min-h-[7.5rem] flex-col-reverse justify-start gap-1.5">
                  {items.map((dot) => {
                    const current = dot.id === problemId
                    const inBlock = dot.blockIndex === blockIndex
                    return (
                      <button
                        key={dot.id}
                        type="button"
                        aria-pressed={current}
                        aria-label={t("dotAria", { name: dot.name, grade: dot.grade, number: dot.blockNumber })}
                        onClick={() => {
                          setBlockIndex(dot.blockIndex)
                          setProblemId(dot.id)
                        }}
                        className={cn(
                          "flex h-7 w-7 items-center justify-center rounded-full border-2 border-forest text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest sm:h-8 sm:w-8",
                          current ? "border-orange bg-orange text-white" : inBlock ? "bg-forest text-white" : "bg-card text-forest",
                        )}
                      >
                        {dot.blockNumber}
                      </button>
                    )
                  })}
                </div>
                <span className={cn("block h-1.5 w-full rounded-full", GRADE_STYLES[level].fill)} aria-hidden="true" />
                <span className="text-xs font-semibold text-foreground sm:text-sm">V{v}</span>
              </li>
            )
          })}
        </ol>
        <p className="mt-4 text-xs text-muted-foreground">{t("scaleHint")}</p>
      </div>
    </div>
  )
}
