import Image from "next/image"
import { Layers } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Picture of a combo (section 6.b.3 of system_architecture.md): its own picture when
 * it has one; otherwise a mosaic with the pictures of the objects it includes
 * (`comboPartImages` in lib/equipos/combos.ts); with none of those, a layers icon.
 * The caller gives the size and shape of the box through `className`.
 */
export function ComboImage({
  imageUrl,
  partImages,
  alt = "",
  className,
  iconClassName = "h-6 w-6",
  sizes,
}: {
  imageUrl: string | null
  partImages: string[]
  alt?: string
  className?: string
  iconClassName?: string
  /** For large boxes: serves the pictures resized by next/image at this width. */
  sizes?: string
}) {
  const images = imageUrl ? [imageUrl] : partImages.slice(0, 4)

  return (
    <span
      className={cn("relative flex shrink-0 items-center justify-center overflow-hidden bg-beige/40", className)}
      role={alt && images.length > 0 ? "img" : undefined}
      aria-label={alt && images.length > 0 ? alt : undefined}
    >
      {images.length === 0 ? (
        <Layers className={cn("text-forest/50", iconClassName)} aria-hidden />
      ) : (
        <span
          className={cn(
            "grid h-full w-full gap-px bg-white/70",
            images.length === 1 && "grid-cols-1",
            images.length === 2 && "grid-cols-2",
            images.length >= 3 && "grid-cols-2 grid-rows-2",
          )}
          aria-hidden
        >
          {images.map((src, index) => {
            // With three pictures the first one takes the whole left column.
            const span = images.length === 3 && index === 0 && "row-span-2"
            return sizes ? (
              <span key={src} className={cn("relative min-h-0", span)}>
                <Image src={src} alt="" fill sizes={sizes} className="object-cover" />
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={src}
                src={src}
                alt=""
                loading="lazy"
                decoding="async"
                className={cn("h-full w-full min-h-0 object-cover", span)}
              />
            )
          })}
        </span>
      )}
    </span>
  )
}
