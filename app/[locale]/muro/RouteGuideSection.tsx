"use client"

import { useState } from "react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { ArrowRight, Download, MousePointerClick, ZoomIn, X } from "lucide-react"
import { GradeBadge, GradeLegend } from "@/components/grades/grade-badge"
import { TopoPhoto } from "@/components/muro/topo-photo"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { GRADE_STYLES, routeLevel } from "@/lib/grades"
import { R2_BASE_URL } from "@/lib/media/r2-url"
import { getMuroRoutePath } from "@/lib/muro/routes"
import { topoBase, TOPO_PHOTO } from "@/lib/muro/topo"
import { cn } from "@/lib/utils"

export type GuideRoute = {
  id: string
  name: string
  level: string
  height: string
}

const GUIDE_IMAGE = `${R2_BASE_URL}/Rutas%20bendito%20sea.png`

/** Interactive topo of the wall (system_architecture.md, section 40): touch a route, on the photo or
 *  in the list of numbers, and it is drawn on the wall with its card. The whole guide image
 *  (table + photo) stays one tap away, to enlarge and to download. */
export default function RouteGuideSection({ routes }: { routes: GuideRoute[] }) {
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const t = useTranslations("Muro.guide")

  const rows = routes.map((route, index) => ({
    ...route,
    number: index + 1,
    level: routeLevel(route.level),
    grade: route.level,
  }))
  const selected = rows.find((row) => row.id === selectedId) ?? null

  return (
    <>
      <section id="topo" className="scroll-mt-24 py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <MousePointerClick aria-hidden="true" className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t("interactiveEyebrow")}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t("interactiveTitle")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("interactiveSubtitle")}
            </p>
          </div>

          <div className="mx-auto grid max-w-5xl items-start gap-8 lg:grid-cols-[minmax(0,26rem)_1fr] lg:gap-12">
            <TopoPhoto
              alt={t("imageAlt")}
              activeId={selected?.id}
              activeNumber={selected?.number}
              sizes="(min-width: 1024px) 26rem, 100vw"
              className="mx-auto w-full max-w-md shadow-md lg:max-w-none"
            >
              {rows.map((row) => {
                const base = topoBase(row.id)
                if (!base) return null
                return (
                  <button
                    key={row.id}
                    type="button"
                    aria-label={t("selectRoute", { number: row.number, name: row.name })}
                    aria-pressed={row.id === selectedId}
                    onClick={() => setSelectedId(row.id === selectedId ? null : row.id)}
                    className="absolute h-[7%] w-[5.6%] -translate-x-1/2 -translate-y-1/2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
                    style={{
                      left: `${(base[0] / TOPO_PHOTO.width) * 100}%`,
                      top: `${(base[1] / TOPO_PHOTO.height) * 100}%`,
                    }}
                  />
                )
              })}
            </TopoPhoto>

            <div>
              <p className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
                <MousePointerClick aria-hidden="true" className="h-4 w-4 shrink-0 text-forest" />
                {t("hint")}
              </p>
              <ul className="grid grid-cols-5 gap-2">
                {rows.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      aria-label={t("selectRoute", { number: row.number, name: row.name })}
                      aria-pressed={row.id === selectedId}
                      onClick={() => setSelectedId(row.id === selectedId ? null : row.id)}
                      className={cn(
                        "flex h-12 w-full items-center justify-center rounded-lg border font-title text-xl transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest motion-reduce:transform-none",
                        GRADE_STYLES[row.level].chip,
                        row.id === selectedId && "ring-2 ring-forest ring-offset-2",
                      )}
                    >
                      {String(row.number).padStart(2, "0")}
                    </button>
                  </li>
                ))}
              </ul>
              <GradeLegend className="mt-4" />

              <div
                role="status"
                aria-live="polite"
                className="mt-6 min-h-36 rounded-2xl border border-border bg-beige/60 p-5"
              >
                {selected ? (
                  <>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      {t("routeNumber", { number: selected.number, total: rows.length })}
                    </p>
                    <p className="mt-1 font-title text-3xl text-forest">{selected.name}</p>
                    <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                      <GradeBadge grade={selected.grade} level={selected.level} showName />
                      {selected.height}
                    </p>
                    <Button asChild className="mt-4 bg-orange text-white hover:bg-orange-dark">
                      <Link href={getMuroRoutePath(selected.id)}>
                        {t("seeRoute")}
                        <ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </>
                ) : (
                  <p className="text-muted-foreground">{t("empty")}</p>
                )}
              </div>

              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t("approx")}</p>
            </div>
          </div>
        </div>
      </section>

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
                  src={GUIDE_IMAGE}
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
                <a href={GUIDE_IMAGE} download="Rutas-Bendito-Sea.png">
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
              src={GUIDE_IMAGE}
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
                href={GUIDE_IMAGE}
                download="Rutas-Bendito-Sea.png"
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
