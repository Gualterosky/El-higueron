import { useId } from "react"
import { cn } from "@/lib/utils"

// Outline of the El Higuerón cliff: flat top on the left, vertical drop to the valley.
const MESA =
  "M0 15 L90 20 L165 27 L315 26 L390 30 L450 36 L525 42 L630 46 L705 54 L765 54 L818 48 L870 56 L915 68 L960 88 L972 98 L969 116 L984 138 L1008 154 L1035 172 L1058 190 L1086 206 L1140 218 L1230 224 L1335 218 L1440 226 L1440 260 L0 260 Z"
const FAR =
  "M960 128 L1050 118 L1130 126 L1220 112 L1320 124 L1440 116 L1440 260 L960 260 Z"
const FRONT =
  "M0 214 C120 196 220 206 330 214 S560 236 700 222 S930 196 1080 210 S1320 232 1440 206 L1440 260 L0 260 Z"

type Props = {
  /**
   * "hero": bottom edge of a photo. Give it the next section's color with a text class; the parent
   * must be `relative overflow-clip` (overflow-hidden would turn the movement off).
   * "footer": last block of a page with a light background, just before the green footer.
   */
  variant: "hero" | "footer"
  className?: string
}

export function MountainSilhouette({ variant, className }: Props) {
  const hero = variant === "hero"
  // A page can show two (its cover and the footer): each needs its own gradient.
  const fadeId = `silhouette-fade-${useId().replace(/[^\w-]/g, "")}`

  return (
    <div
      aria-hidden="true"
      className={cn(
        "silhouette pointer-events-none h-(--silhouette-height) overflow-clip",
        // The 1px overlap hides the seam: the photo's edge, or the footer's top border.
        hero ? "absolute inset-x-0 -bottom-px text-background" : "relative z-10 -mb-px text-forest",
        className
      )}
    >
      <svg viewBox="0 0 1440 260" preserveAspectRatio="none" fill="currentColor" className="block h-full w-full">
        {hero ? (
          // Fades in behind the see-through cliff, so its left edge is not visible through it.
          <linearGradient id={fadeId} gradientUnits="userSpaceOnUse" x1="965" x2="1160" y1="0" y2="0">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0.4" />
          </linearGradient>
        ) : null}
        <path d={FAR} fill={hero ? `url(#${fadeId})` : "#c5d3bd"} className="silhouette-far" />
        <path d={MESA} fill={hero ? undefined : "#4f7f5b"} className={cn("silhouette-mesa", hero && "opacity-65")} />
        <path d={FRONT} />
      </svg>
    </div>
  )
}
