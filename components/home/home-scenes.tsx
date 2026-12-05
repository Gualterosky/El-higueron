import type { CSSProperties, ReactNode } from "react"
import { ChevronsDown } from "lucide-react"
import { SitePhoto } from "@/components/media/site-photo"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import type { PhotoName } from "@/lib/media/photos"
import { cn } from "@/lib/utils"

export type HomeScene = {
  key: string
  photo: PhotoName
  /** Framing of the photo, for example `object-[35%_center]`. */
  photoClassName?: string
  /** Gradient over the photo so the text can be read. */
  shadeClassName: string
  /** Where the text sits. Default: at the bottom, above the silhouette. */
  align?: "bottom" | "top"
  children: ReactNode
}

type Props = {
  scenes: HomeScene[]
  /** "Scroll" label shown on computers while there are scenes left. */
  hint: string
}

/** Share of each step of the scroll spent fading the next scene in (the rest holds it still). */
const FADE_START = 0.15
const FADE_END = 0.65

/**
 * Home cover in scenes (system_architecture.md, section 26.8). The first scene is the classic
 * cover; while scrolling, the stage stays still and the next scenes fade in over it. Everything
 * is CSS (`.home-scenes*` in app/globals.css): where scroll-driven animations are not supported,
 * or the person asked for less motion, only the first scene is shown.
 */
export function HomeScenes({ scenes, hint }: Props) {
  const steps = scenes.length - 1

  return (
    <section
      className="home-scenes relative bg-forest"
      style={{ "--scene-count": scenes.length } as CSSProperties}
    >
      <div className="home-scenes-stage relative overflow-clip">
        {scenes.map((scene, index) => {
          const first = index === 0
          const style = first
            ? undefined
            : ({
                "--scene-from": `${(((index - 1 + FADE_START) / steps) * 100).toFixed(2)}%`,
                "--scene-to": `${(((index - 1 + FADE_END) / steps) * 100).toFixed(2)}%`,
              } as CSSProperties)
          const top = scene.align === "top"

          return (
            <div
              key={scene.key}
              className={cn(
                // isolate: the z-10 of the text stays inside its scene, so the next one covers it.
                "home-scene relative isolate",
                first ? "flex min-h-[88svh]" : "home-scene-next",
                top ? "items-start" : "items-end",
              )}
              style={style}
            >
              <SitePhoto
                name={scene.photo}
                sizes="100vw"
                className={cn("object-cover", scene.photoClassName)}
                priority={first}
              />
              <div className={cn("absolute inset-0", scene.shadeClassName)} />
              <div
                className={cn(
                  "home-scene-text container relative z-10 mx-auto px-4 pb-[calc(var(--silhouette-height)+1.5rem)] lg:px-8",
                  top ? "pt-16 md:pt-24" : "pt-24",
                )}
              >
                {scene.children}
              </div>
            </div>
          )
        })}

        <MountainSilhouette variant="hero" className="z-10 text-beige" />

        {steps > 0 ? (
          <p
            aria-hidden="true"
            className="home-scenes-hint absolute bottom-[calc(var(--silhouette-height)+1rem)] right-8 z-20 hidden items-center gap-2 text-sm font-medium text-white/80"
          >
            {hint}
            <ChevronsDown className="size-4 animate-bounce" />
          </p>
        ) : null}
      </div>
    </section>
  )
}
