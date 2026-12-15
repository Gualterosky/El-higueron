"use client"

import { useState } from "react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { Download, X, ZoomIn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { GUIDE_DOWNLOAD_PATH, GUIDE_FILE_NAME, GUIDE_IMAGE_URL } from "@/lib/muro/guide-image"

/** The whole guide image (table and photo), to enlarge and to download. The interactive topo is
 *  components/muro/wall-explorer.tsx (system_architecture.md, section 40.3). */
export default function RouteGuideSection() {
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const t = useTranslations("Muro.guide")

  return (
    <>
      {/* The guide as it always was: the whole image with the numbers and the names. Enlarge and download. */}
      <section id="guia-completa" className="scroll-mt-24 bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <ZoomIn className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t("eyebrow")}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t("title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("subtitle")}
            </p>
          </div>

          <div className="mx-auto max-w-5xl">
            <div className="group relative overflow-hidden rounded-2xl shadow-md">
              <div
                // Same proportion as the image (1500 × 1125), so there is no empty band around it.
                className="relative aspect-[4/3] cursor-zoom-in bg-white"
                onClick={() => setLightboxOpen(true)}
              >
                <Image
                  src={GUIDE_IMAGE_URL}
                  alt={t("imageAlt")}
                  fill
                  sizes="(min-width: 1024px) 1024px, 100vw"
                  className="object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-forest/0 transition-colors duration-300 group-hover:bg-forest/10">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/80 opacity-0 shadow-lg backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-100">
                    <ZoomIn className="h-6 w-6 text-forest" />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Button
                size="lg"
                className="bg-forest text-white hover:bg-forest/90"
                onClick={() => setLightboxOpen(true)}
              >
                <ZoomIn className="mr-2 h-5 w-5" />
                {t("fullscreen")}
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-forest text-forest hover:bg-forest hover:text-white"
              >
                <a href={GUIDE_DOWNLOAD_PATH} download={GUIDE_FILE_NAME}>
                  <Download className="mr-2 h-5 w-5" />
                  {t("download")}
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>
      {/* Lightbox: the whole guide image (table and photo) */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            onClick={() => setLightboxOpen(false)}
            aria-label={t("close")}
          >
            <X className="h-5 w-5" />
          </button>

          <div
            className="relative w-full max-w-6xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={GUIDE_IMAGE_URL}
              alt={t("imageAlt")}
              width={1500}
              height={1125}
              sizes="100vw"
              className="mx-auto h-auto max-h-[85vh] w-auto rounded-xl object-contain shadow-2xl"
            />
          </div>

          <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
            <Button
              asChild
              size="lg"
              className="bg-orange text-white hover:bg-orange-dark shadow-lg"
            >
              <a
                href={GUIDE_DOWNLOAD_PATH}
                download={GUIDE_FILE_NAME}
                onClick={(e) => e.stopPropagation()}
              >
                <Download className="mr-2 h-5 w-5" />
                {t("download")}
              </a>
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
