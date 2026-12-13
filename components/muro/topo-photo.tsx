import Image from "next/image"
import type { ReactNode } from "react"
import { TOPO_PHOTO, topoAnchor, topoPathData } from "@/lib/muro/topo"
import { cn } from "@/lib/utils"

type Props = {
  alt: string
  /** Route to mark on the wall. Without it the photo is shown as it is. */
  activeId?: string
  /** Number written on the anchor of the marked route. */
  activeNumber?: number
  /** Layer above the photo, positioned inside it (for example the buttons of the topo). */
  children?: ReactNode
  priority?: boolean
  sizes?: string
  className?: string
}

/** Photo of the wall with, optionally, one route marked on it: the topo that every route page
 *  and the muro page share (system_architecture.md, section 40). It is drawn in the same
 *  712 x 904 space as `TOPO_PATHS`, so the marking stays on the photo at any size. */
export function TopoPhoto({ alt, activeId, activeNumber, children, priority, sizes, className }: Props) {
  const path = activeId ? topoPathData(activeId) : ""
  const anchor = activeId ? topoAnchor(activeId) : null

  return (
    <div
      className={cn("relative overflow-hidden rounded-2xl bg-forest/10", className)}
      style={{ aspectRatio: `${TOPO_PHOTO.width} / ${TOPO_PHOTO.height}` }}
    >
      <Image
        src={TOPO_PHOTO.src}
        alt={alt}
        fill
        priority={priority}
        sizes={sizes ?? "(min-width: 1024px) 40vw, 100vw"}
        className="object-cover"
      />
      {path ? (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${TOPO_PHOTO.width} ${TOPO_PHOTO.height}`}
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <rect width={TOPO_PHOTO.width} height={TOPO_PHOTO.height} className="fill-black/30" />
          {/* key: a new route draws itself again */}
          <g key={activeId} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={path} pathLength={1} className="topo-draw stroke-white" strokeOpacity={0.92} strokeWidth={13} />
            <path d={path} pathLength={1} className="topo-draw stroke-forest" strokeWidth={6} />
          </g>
          {anchor && activeNumber !== undefined ? (
            <g transform={`translate(${anchor[0]} ${anchor[1]})`}>
              <circle r={19} className="fill-orange stroke-white" strokeWidth={3} />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-white font-sans text-[20px] font-semibold"
              >
                {activeNumber}
              </text>
            </g>
          ) : null}
        </svg>
      ) : null}
      {children}
    </div>
  )
}
