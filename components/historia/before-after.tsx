"use client"

import { useState, type ReactNode } from "react"
import { ChevronsLeftRight } from "lucide-react"

type Props = {
  /** Usually two `SitePhoto` of the same place, rendered by the page. */
  before: ReactNode
  after: ReactNode
  labels: { before: string; after: string; compare: string }
}

/**
 * Two photos of the same place, one over the other: the slider uncovers the "before" one
 * (system_architecture.md, 29). The range input does the work, so the keyboard and screen
 * readers can use it too.
 */
export function BeforeAfter({ before, after, labels }: Props) {
  const [position, setPosition] = useState(50)

  return (
    <div className="relative aspect-[4/3] select-none overflow-clip rounded-2xl ring-orange ring-offset-2 has-[input:focus-visible]:ring-4">
      <div className="absolute inset-0">{after}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        {before}
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-white shadow-lg"
        style={{ left: `${position}%` }}
      >
        <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-forest shadow-lg">
          <ChevronsLeftRight className="size-5" />
        </span>
      </div>

      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">
        {labels.before}
      </span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">
        {labels.after}
      </span>

      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(event) => setPosition(Number(event.target.value))}
        aria-label={labels.compare}
        className="absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
    </div>
  )
}
