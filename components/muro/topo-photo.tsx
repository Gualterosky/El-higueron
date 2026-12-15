import Image from "next/image"
import type { ReactNode } from "react"
import {
  TOPO_PHOTO,
  topoAnchor,
  topoBox,
  topoLineColor,
  topoMarks,
  topoNumberColor,
  topoPathData,
} from "@/lib/muro/topo"
import { cn } from "@/lib/utils"

export type TopoRoute = { id: string; number: number }

type Props = {
  alt: string
  /** Routes to mark on the wall, with the number of their box. Without any the photo is shown as it is. */
  active?: readonly TopoRoute[]
  /** Layer above the photo, positioned inside it (for example the buttons of the topo). */
  children?: ReactNode
  priority?: boolean
  sizes?: string
  className?: string
}

/** Anchor as the photo draws it: a white circle with an arrow pointing down. */
function AnchorMark({ x, y }: { x: number; y: number }) {
  const shape = (
    <>
      <circle r={14.5} />
      <path d="M-4.5 10V25L-17 18L0 50L17 18L4.5 25V10Z" />
    </>
  )
  return (
    <g transform={`translate(${x} ${y})`} strokeLinejoin="round">
      <g stroke="#12125c" strokeWidth={7}>{shape}</g>
      <g className="fill-white">{shape}</g>
    </g>
  )
}

/** Line of a route, from its numbered box (drawn on top later) to its anchor. */
function routeLine(id: string): string {
  const box = topoBox(id)
  const line = topoPathData(id)
  return line && box ? `M${box[0]} ${box[1]} L${line.slice(1)}` : line
}

/** Marks of a route over its line: its anchors, or the arrow it ends in, and the X. */
function RouteMarks({ id }: { id: string }) {
  const anchor = topoAnchor(id)
  const { arrow, cross, middleAnchor } = topoMarks(id)
  const anchors = [middleAnchor, arrow ? null : anchor].filter((point) => point != null)

  return (
    <>
      {anchors.map(([x, y]) => (
        <AnchorMark key={`${x}-${y}`} x={x} y={y} />
      ))}
      {arrow ? (
        <polygon points={arrow.join(" ")} className="fill-white" stroke="#111111" strokeWidth={4} strokeLinejoin="round" />
      ) : null}
      {cross ? (
        <g transform={`translate(${cross[0]} ${cross[1]})`} strokeLinecap="round">
          <path d="M-10 -10L10 10M10 -10L-10 10" stroke="#111111" strokeWidth={12} />
          <path d="M-10 -10L10 10M10 -10L-10 10" className="stroke-white" strokeWidth={6} />
        </g>
      ) : null}
    </>
  )
}

/** The numbered box of the photo, lit up together with its line. */
function NumberBox({ id, number }: TopoRoute) {
  const box = topoBox(id)
  if (!box) return null
  return (
    <g transform={`translate(${box[0]} ${box[1]})`}>
      <rect x={-19} y={-19} width={38} height={38} rx={5} fill={topoLineColor(id)} stroke="#111111" strokeWidth={3} />
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fill={topoNumberColor(id)}
        className="font-sans text-[24px] font-bold"
      >
        {number}
      </text>
    </g>
  )
}

/** Photo of the wall with, optionally, some routes marked on it: the topo that every route page
 *  and the muro page share (system_architecture.md, section 40). It is drawn in the same
 *  712 x 904 space as `TOPO_PATHS`, so the marking stays on the photo at any size. */
export function TopoPhoto({ alt, active = [], children, priority, sizes, className }: Props) {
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
      {active.length > 0 ? (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${TOPO_PHOTO.width} ${TOPO_PHOTO.height}`}
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <rect width={TOPO_PHOTO.width} height={TOPO_PHOTO.height} className="fill-black/30" />
          {/* key: a new route draws itself again. Dark edge first, so the line stands out on the
              pale rock; the core keeps the color the route has in the photo. */}
          {active.map(({ id }) => (
            <g key={id} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={routeLine(id)} pathLength={1} className="topo-draw" stroke="#111111" strokeOpacity={0.9} strokeWidth={16} />
              <path d={routeLine(id)} pathLength={1} className="topo-draw" stroke={topoLineColor(id)} strokeWidth={9} />
            </g>
          ))}
          {/* Marks and numbers after every line, so no line of another route covers them. */}
          {active.map(({ id }) => (
            <RouteMarks key={id} id={id} />
          ))}
          {active.map((route) => (
            <NumberBox key={route.id} {...route} />
          ))}
        </svg>
      ) : null}
      {children}
    </div>
  )
}
