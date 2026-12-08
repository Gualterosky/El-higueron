import { useId } from "react"

type Props = {
  texts: {
    title: string
    description: string
    note: string
    road: string
    cats: string
    virgin: string
    wall: string
    rocks: string
  }
}

/** Numbered points of the drawing (viewBox units); the legend below repeats them as text. */
const PINS = [
  { key: "cats", x: 44, y: 121 },
  { key: "virgin", x: 764, y: 125 },
  { key: "wall", x: 420, y: 228 },
  { key: "rocks", x: 520, y: 330 },
] as const

/** Rocks at the foot of the mountain: the ones the dynamite pushed down (x, y, rx, ry). */
const ROCKS = [
  [96, 352, 22, 15],
  [150, 360, 30, 19],
  [262, 350, 20, 13],
  [330, 362, 34, 21],
  [458, 356, 26, 17],
  [520, 364, 36, 22],
  [596, 354, 22, 14],
  [652, 366, 30, 19],
  [724, 354, 18, 12],
] as const

/** How far each corner of a rock sits from its centre: an uneven outline, not an egg. */
const ROCK_SHAPE = [1, 0.82, 1.08, 0.9, 1, 0.78, 1.05, 0.88]

/** Corners of a rock, flat at the bottom where it rests on the ground. */
function rockPoints(x: number, y: number, rx: number, ry: number, seed: number): string {
  return ROCK_SHAPE.map((factor, i) => {
    const angle = Math.PI + (i / (ROCK_SHAPE.length - 1)) * Math.PI
    const k = ROCK_SHAPE[(i + seed) % ROCK_SHAPE.length] * factor
    return `${(x + Math.cos(angle) * rx * k).toFixed(1)},${(y + ry * 0.45 + Math.sin(angle) * ry * 1.3 * k).toFixed(1)}`
  }).join(" ")
}

/** Little trees on the top of the mountain and in the meadow (x of the base, y of the base, height). */
const TREES = [
  [80, 84, 26],
  [130, 76, 32],
  [210, 70, 24],
  [560, 66, 30],
  [610, 72, 22],
  [690, 86, 28],
  [36, 352, 30],
  [222, 360, 26],
  [404, 380, 24],
  [770, 372, 30],
] as const

/**
 * Front view of the mountain for the history page (system_architecture.md, 29): the road along
 * its edge, the Bendito Sea wall below it and the rocks of the 1950s blast at its foot.
 * Approximate and not to scale; the owner described it, there is no survey behind it.
 */
export function MountainDiagram({ texts }: Props) {
  const id = useId().replace(/[^\w-]/g, "")
  const legend = PINS.map((pin, index) => ({ ...pin, number: index + 1, text: texts[pin.key] }))

  return (
    <figure className="rounded-3xl bg-white/5 p-4 ring-1 ring-white/10 sm:p-6">
      <svg
        viewBox="0 0 800 420"
        role="img"
        aria-labelledby={`${id}-title ${id}-desc`}
        className="h-auto w-full"
      >
        <title id={`${id}-title`}>{texts.title}</title>
        <desc id={`${id}-desc`}>{texts.description}</desc>

        {/* Rock of the mountain */}
        <path
          d="M0 420 L0 70 C90 60 160 48 240 52 C330 56 400 40 480 44 C570 48 650 60 720 74 C760 82 785 92 800 100 L800 420 Z"
          fill="oklch(0.42 0.02 80)"
        />
        {/* Forest on top, above the road */}
        <path
          d="M0 70 C90 60 160 48 240 52 C330 56 400 40 480 44 C570 48 650 60 720 74 C760 82 785 92 800 100 L800 132 C560 118 300 112 0 124 Z"
          fill="oklch(0.4 0.08 150)"
        />
        {/* Cracks of the cliff */}
        <g stroke="white" strokeOpacity="0.12" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M120 150 L126 210 L118 290" />
          <path d="M220 146 L214 240 L224 310" />
          <path d="M300 160 L306 230" />
          <path d="M560 150 L552 220 L562 300" />
          <path d="M640 160 L648 260" />
          <path d="M710 150 L704 240 L712 300" />
        </g>
        {/* The Bendito Sea wall, between the road and the ground */}
        <path
          d="M345 142 L495 140 L506 318 L334 320 Z"
          fill="oklch(0.82 0.13 62)"
          fillOpacity="0.16"
          stroke="oklch(0.82 0.13 62)"
          strokeWidth="2.5"
          strokeDasharray="7 5"
        />
        {/* The road (the tunnel of the 1950s), from the Casa de los Gatos to the Mirador de la Virgen */}
        <path d="M44 121 C250 110 520 108 764 125" stroke="oklch(0.575 0.165 48)" strokeWidth="10" fill="none" strokeLinecap="round" />
        <path d="M44 121 C250 110 520 108 764 125" stroke="white" strokeOpacity="0.85" strokeWidth="1.5" strokeDasharray="10 8" fill="none" />
        {/* Meadow at the foot */}
        <path
          d="M0 332 C150 318 300 336 420 328 C560 320 680 338 800 326 L800 420 L0 420 Z"
          fill="oklch(0.48 0.09 145)"
        />
        {/* The rocks the dynamite pushed down */}
        <g fill="oklch(0.78 0.01 80)" stroke="oklch(0.55 0.02 80)" strokeWidth="2" strokeLinejoin="round">
          {ROCKS.map(([x, y, rx, ry], index) => (
            <polygon key={`${x}-${y}`} points={rockPoints(x, y, rx, ry, index)} />
          ))}
        </g>
        <g fill="oklch(0.3 0.07 150)">
          {TREES.map(([x, y, h]) => (
            <path key={`${x}-${y}`} d={`M${x - h * 0.4} ${y} L${x} ${y - h} L${x + h * 0.4} ${y} Z`} />
          ))}
        </g>

        {/* Numbered points, explained in the legend */}
        {legend.map((pin) => (
          <g key={pin.key} aria-hidden="true">
            {/* Big enough to read on a phone, where the drawing is ~300px wide */}
            <circle cx={pin.x} cy={pin.y} r="21" fill="oklch(0.575 0.165 48)" stroke="white" strokeWidth="3.5" />
            <text
              x={pin.x}
              y={pin.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill="white"
              fontSize="21"
              fontWeight="700"
              fontFamily="inherit"
            >
              {pin.number}
            </text>
          </g>
        ))}
      </svg>

      <figcaption className="mt-5">
        <ul className="grid gap-3 text-sm text-white/85 sm:grid-cols-2">
          <li className="flex items-center gap-3 sm:col-span-2">
            <span aria-hidden="true" className="h-2.5 w-9 shrink-0 rounded-full bg-orange" />
            {texts.road}
          </li>
          {legend.map((pin) => (
            <li key={pin.key} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-white bg-orange text-xs font-bold text-white"
              >
                {pin.number}
              </span>
              <span className="pt-1">{pin.text}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-white/60">{texts.note}</p>
      </figcaption>
    </figure>
  )
}
