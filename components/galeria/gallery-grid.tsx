"use client"

import { useRef, useState, useSyncExternalStore } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { ProgressiveImage } from "@/components/media/progressive-image"
import {
  GALLERY_PHOTO_TRANSITION,
  GalleryLightbox,
  galleryPhotoWidth,
  galleryTileId,
  type GalleryPreview,
} from "@/components/galeria/gallery-lightbox"
import { withViewTransition } from "@/lib/client/view-transition"
import type { GalleryImage } from "@/lib/media/gallery"

const categoryKeys = ["all", "escalada", "boulder", "camping", "naturaleza"] as const

/** Mosaic columns per screen width, widest first. */
const COLUMN_QUERIES = [
  ["(min-width: 1280px)", 4],
  ["(min-width: 768px)", 3],
] as const
const MIN_COLUMNS = 2

/** Photos shown at first and added each time. */
const PAGE_SIZE = 48

function subscribeToWidth(onChange: () => void) {
  const queries = COLUMN_QUERIES.map(([query]) => window.matchMedia(query))
  queries.forEach((query) => query.addEventListener("change", onChange))
  return () => queries.forEach((query) => query.removeEventListener("change", onChange))
}

function useColumns(): number {
  return useSyncExternalStore(
    subscribeToWidth,
    () => COLUMN_QUERIES.find(([query]) => window.matchMedia(query).matches)?.[1] ?? MIN_COLUMNS,
    () => MIN_COLUMNS,
  )
}

type Props = {
  images: GalleryImage[]
}

export function GalleryGrid({ images }: Props) {
  const t = useTranslations("Galeria")
  const [selectedCategory, setSelectedCategory] = useState<(typeof categoryKeys)[number]>("all")
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [preview, setPreview] = useState<GalleryPreview>(null)
  const closingTile = useRef<HTMLElement | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const columnCount = useColumns()

  const filteredImages = selectedCategory === "all"
    ? images
    : images.filter((image) => image.category === selectedCategory)

  // The photos are dealt out like cards: a photo never jumps to another column
  // when the real size of the ones above it is known.
  const columns = Array.from({ length: columnCount }, (_, column) =>
    filteredImages
      .slice(0, visibleCount)
      .map((image, index) => ({ image, index }))
      .filter(({ index }) => index % columnCount === column),
  )

  /**
   * Opening: the tile grows into the big photo; closing: it shrinks back to its
   * place (view transition, section 31 of system_architecture.md). Moving between
   * photos changes them without that movement.
   */
  const changeLightbox = (next: number | null) => {
    const tile = (index: number) => document.getElementById(galleryTileId(index))
    const previewOf = (index: number): GalleryPreview => {
      const img = tile(index)?.querySelector("img")
      if (!img?.currentSrc || !img.naturalWidth) return null
      return { src: img.currentSrc, width: galleryPhotoWidth(img.naturalWidth / img.naturalHeight) }
    }

    if (next === null) {
      if (lightboxIndex === null) return
      const from = tile(lightboxIndex)
      const transition = withViewTransition(() => {
        setLightboxIndex(null)
        if (from) from.style.viewTransitionName = GALLERY_PHOTO_TRANSITION
      })
      const done = () => {
        from?.style.removeProperty("view-transition-name")
        if (closingTile.current === from) closingTile.current = null
      }
      closingTile.current = from
      if (transition) transition.finished.then(done, done)
      else done()
      return
    }

    if (lightboxIndex !== null) {
      setPreview(previewOf(next))
      setLightboxIndex(next)
      return
    }

    const from = tile(next)
    const nextPreview = previewOf(next)
    // A photo still shrinking back keeps the name: two at once would cancel this one.
    closingTile.current?.style.removeProperty("view-transition-name")
    closingTile.current = null
    if (from) from.style.viewTransitionName = GALLERY_PHOTO_TRANSITION
    withViewTransition(() => {
      from?.style.removeProperty("view-transition-name")
      setPreview(nextPreview)
      setLightboxIndex(next)
    })
  }

  return (
    <div className="flex flex-col">
      {/* The cover (GalleryHero) is rendered by the page, on the server. */}
      {/* Filter Buttons */}
      <section className="border-b border-border bg-background py-6">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {categoryKeys.map((category) => (
              <Button
                key={category}
                variant={selectedCategory === category ? "default" : "outline"}
                aria-pressed={selectedCategory === category}
                className={
                  selectedCategory === category
                    ? "bg-forest text-white hover:bg-forest-light"
                    : "border-forest text-forest hover:bg-forest hover:text-white"
                }
                onClick={() => {
                  setSelectedCategory(category)
                  setVisibleCount(PAGE_SIZE)
                }}
              >
                {t(`filters.${category}`)}
              </Button>
            ))}
          </div>
        </div>
      </section>

      {/* Mosaic */}
      <section className="py-12 lg:py-20">
        <div className="container mx-auto px-4 lg:px-8">
          {filteredImages.length === 0 ? (
            <p className="text-center text-muted-foreground">{t("empty")}</p>
          ) : (
            <div className="flex gap-3 sm:gap-4">
              {columns.map((column, columnIndex) => (
                <div key={columnIndex} className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
                  {column.map(({ image, index }) => (
                    <GalleryTile
                      key={image.src}
                      id={galleryTileId(index)}
                      image={image}
                      alt={t("photoAlt", {
                        category: t(`filters.${image.category}`),
                        number: index + 1,
                        total: filteredImages.length,
                      })}
                      label={t(`filters.${image.category}`)}
                      onOpen={() => changeLightbox(index)}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}

          {visibleCount < filteredImages.length ? (
            <div className="mt-10 text-center">
              <Button
                variant="outline"
                className="border-forest text-forest hover:bg-forest hover:text-white"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              >
                {t("showMore")}
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      <GalleryLightbox
        images={filteredImages}
        index={lightboxIndex}
        preview={preview}
        onIndexChange={changeLightbox}
      />
    </div>
  )
}

type TileProps = {
  id: string
  image: GalleryImage
  alt: string
  label: string
  onOpen: () => void
}

function GalleryTile({ id, image, alt, label, onOpen }: TileProps) {
  // The bucket does not say the size of each photo: it is known once loaded, and
  // kept so that the page does not move when the photo is released from memory.
  const [ratio, setRatio] = useState(4 / 3)

  return (
    <button
      id={id}
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="group relative block w-full overflow-hidden rounded-xl bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
      style={{ aspectRatio: ratio }}
    >
      {/* The name does not depend on the photo being loaded. */}
      <span className="sr-only">{alt}</span>
      <ProgressiveImage
        src={image.src}
        alt=""
        optimizeWidth={640}
        onRatio={setRatio}
        className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
      />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 text-left text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
      </span>
    </button>
  )
}
