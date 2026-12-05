"use client"

import { useEffect, useRef } from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { ProgressiveImage } from "@/components/media/progressive-image"
import type { GalleryImage } from "@/lib/media/gallery"

/** The tile and the big photo share this name while one turns into the other. */
export const GALLERY_PHOTO_TRANSITION = "gallery-photo"

/** Copy of the photo already shown by its tile, to show while the sharp one loads. */
export type GalleryPreview = { src: string; width: string } | null

/**
 * CSS width of the big photo for a width / height ratio: the 1200 px version, no wider
 * than the screen (minus the side padding) nor taller than its space (`PHOTO_CLASS`).
 */
export const galleryPhotoWidth = (ratio: number) =>
  `min(1200px, calc(100vw - 2rem), calc((100svh - 10rem) * ${ratio.toFixed(4)}))`

const PHOTO_CLASS = "mx-auto max-h-[calc(100svh-10rem)] rounded-lg"

type Props = {
  images: GalleryImage[]
  /** null: closed. */
  index: number | null
  preview: GalleryPreview
  onIndexChange: (index: number | null) => void
}

const CONTROL =
  "flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"

export const galleryTileId = (index: number) => `gallery-photo-${index}`

/** Full-screen view. Radix keeps the focus inside and closes it with Escape. */
export function GalleryLightbox({ images, index, preview, onIndexChange }: Props) {
  const t = useTranslations("Galeria")
  const total = images.length
  const image = index === null ? undefined : images[index]

  const lastIndex = useRef(0)

  useEffect(() => {
    if (index === null) return
    lastIndex.current = index
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") onIndexChange((index - 1 + total) % total)
      if (event.key === "ArrowRight") onIndexChange((index + 1) % total)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [index, total, onIndexChange])

  const category = image ? t(`filters.${image.category}`) : ""

  return (
    <DialogPrimitive.Root open={image !== undefined} onOpenChange={(open) => { if (!open) onIndexChange(null) }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/95 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // No trigger: without this the keyboard would go back to the top of the page.
          onCloseAutoFocus={() => document.getElementById(galleryTileId(lastIndex.current))?.focus()}
          className="fixed inset-0 z-50 flex flex-col text-white outline-none"
        >
          <div className="flex items-center justify-between gap-4 p-4">
            <DialogPrimitive.Title className="font-title text-xl">{category}</DialogPrimitive.Title>
            <DialogPrimitive.Close className={CONTROL} aria-label={t("lightbox.close")}>
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>

          {image && index !== null ? (
            <>
              <div
                className="flex min-h-0 flex-1 items-center justify-center px-4"
                onClick={(event) => { if (event.target === event.currentTarget) onIndexChange(null) }}
              >
                <ProgressiveImage
                  key={image.src}
                  src={image.src}
                  alt={t("photoAlt", { category, number: index + 1, total })}
                  mode="natural"
                  optimizeWidth={1200}
                  preview={preview}
                  containerClassName="max-w-full"
                  containerStyle={{ viewTransitionName: GALLERY_PHOTO_TRANSITION }}
                  className={PHOTO_CLASS}
                  naturalPlaceholderClassName="h-[60svh] w-[80vw] max-w-4xl rounded-lg bg-stone-900"
                />
              </div>
              <div className="flex items-center justify-center gap-6 p-4">
                <button
                  type="button"
                  className={CONTROL}
                  onClick={() => onIndexChange((index - 1 + total) % total)}
                  aria-label={t("lightbox.prev")}
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <span aria-live="polite" className="min-w-20 text-center text-sm text-white/80">
                  {index + 1} / {total}
                </span>
                <button
                  type="button"
                  className={CONTROL}
                  onClick={() => onIndexChange((index + 1) % total)}
                  aria-label={t("lightbox.next")}
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </div>
            </>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
