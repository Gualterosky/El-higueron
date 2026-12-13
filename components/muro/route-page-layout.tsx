import { ViewTransition } from "react"
import { ArrowLeft } from "lucide-react"
import { GradeBadge } from "@/components/grades/grade-badge"
import { NumberStrip } from "@/components/guide/number-strip"
import { TechSheet } from "@/components/guide/tech-sheet"
import { AscentForm } from "@/components/muro/ascent-form"
import { RoutePublications } from "@/components/muro/route-publications"
import { RouteRecommendations } from "@/components/muro/route-recommendations"
import { RouteWorkspace } from "@/components/muro/route-workspace"
import { TopoPhoto } from "@/components/muro/topo-photo"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { routeLevel } from "@/lib/grades"
import { parseAnchorCount, parseHeightMeters, WALL_MAX_HEIGHT } from "@/lib/muro/profile"
import {
  getMuroRoute,
  getMuroRoutePath,
  MURO_ROUTES,
  type MuroRouteMeta,
  type StyleKey,
} from "@/lib/muro/routes"
import { getTheCragUrl } from "@/lib/thecrag"
import { routeNameTransition } from "@/lib/muro/view-transition"
import { getTranslations, setRequestLocale } from "next-intl/server"

type Props = {
  routeId: MuroRouteMeta["id"]
  locale: string
}

function localizeValue(
  value: string,
  t: Awaited<ReturnType<typeof getTranslations<"MuroRoute">>>
) {
  if (value === "Por definir") return t("porDefinir")
  if (value === "Proyecto") return t("proyecto")
  return value
}

/** Page of one wall route (system_architecture.md, section 40): guidebook header with the route
 *  marked on the wall, then tabs with a to-scale profile at the side, then the strip of all routes. */
export async function RoutePageLayout({ routeId, locale }: Props) {
  setRequestLocale(locale)
  const route = getMuroRoute(routeId)
  if (!route) return null

  const t = await getTranslations("MuroRoute")
  const routeName = t(`${routeId}.routeName`)
  const description = t(`${routeId}.description`)
  const tips = t.raw(`${routeId}.tips`) as string[]
  const style = t(`styles.${route.styleKey as StyleKey}`)
  const level = localizeValue(route.level, t)
  const height = localizeValue(route.height, t)
  const anchors = localizeValue(route.anchors, t)
  const gradeLevel = routeLevel(route.level)

  const stripItems = MURO_ROUTES.map((item) => ({
    id: item.id,
    number: item.number,
    href: getMuroRoutePath(item.id),
    name: t(`${item.id}.routeName`),
    level: routeLevel(item.level),
  }))

  return (
    <div className="flex flex-col">
      <header className="border-b border-border bg-beige/50">
        <div className="container mx-auto px-4 pb-12 pt-6 lg:px-8">
          <Link
            href="/muro"
            className="inline-flex items-center gap-2 text-sm font-medium text-forest transition-colors hover:text-forest/80"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            {t("back")}
          </Link>

          <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-16">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {t("header.eyebrow", { n: route.number, total: MURO_ROUTES.length })} · {style}
              </p>
              <div className="mt-4 flex items-end gap-4 sm:gap-6">
                <span aria-hidden="true" className="font-title text-8xl leading-[0.8] text-orange-dark sm:text-9xl">
                  {String(route.number).padStart(2, "0")}
                </span>
                <h1 className="text-balance text-4xl leading-none text-forest md:text-5xl lg:text-6xl">
                  <ViewTransition name={routeNameTransition(routeId)} share="morph" default="none">
                    <span className="inline-block">{routeName}</span>
                  </ViewTransition>
                </h1>
              </div>
              <GradeBadge grade={level} level={gradeLevel} showName className="mt-6 px-3.5 py-1 text-base" />
              <TechSheet
                className="mt-8"
                items={[
                  { label: t("labels.nivel"), value: level },
                  { label: t("labels.altura"), value: height },
                  { label: t("labels.chapas"), value: anchors },
                  { label: t("labels.estilo"), value: style },
                ]}
              />
            </div>

            <figure className="mx-auto w-full max-w-sm lg:max-w-none">
              <TopoPhoto
                alt={t("topo.alt", { name: routeName })}
                activeId={routeId}
                activeNumber={route.number}
                priority
              />
              <figcaption className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {t("topo.note")}{" "}
                <Link href="/muro#topo" className="font-medium text-forest underline underline-offset-2">
                  {t("topo.full")}
                </Link>
              </figcaption>
            </figure>
          </div>
        </div>
      </header>

      <RouteWorkspace
        number={route.number}
        name={routeName}
        grade={level}
        level={gradeLevel}
        height={height}
        anchors={anchors}
        description={description}
        builders={route.builders}
        tips={tips}
        meters={parseHeightMeters(route.height)?.max ?? null}
        anchorCount={parseAnchorCount(route.anchors)}
        maxMeters={WALL_MAX_HEIGHT}
        theCragHref={route.theCragId ? getTheCragUrl("route", route.theCragId, locale) : undefined}
        ascents={<RoutePublications routeId={routeId} locale={locale} />}
        register={
          <AscentForm
            defaultRouteIds={[
              route.subLevels?.length ? `${routeId}-${route.subLevels[0]}` : routeId,
            ]}
          />
        }
        after={<RouteRecommendations currentRouteId={routeId} locale={locale} />}
      />

      <section className="border-t bg-beige py-12">
        <div className="container mx-auto px-4 lg:px-8">
          <NumberStrip
            items={stripItems}
            currentId={routeId}
            label={t("strip.label")}
            prevLabel={t("prev")}
            nextLabel={t("next")}
          />
          <div className="mt-8 text-center">
            <Button asChild className="bg-orange text-white hover:bg-orange-dark">
              <Link href="/muro">{t("allRoutes")}</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4 text-center lg:px-8">
          <h2 className="mb-4 text-2xl font-bold text-foreground md:text-3xl">
            {t("cta.title")}
          </h2>
          <p className="mx-auto mb-8 max-w-xl text-muted-foreground">
            {t("cta.subtitle")}
          </p>
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
              <Link href="/equipos">{t("cta.equipos")}</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-forest text-forest hover:bg-forest hover:text-white"
            >
              <Link href="/visita">{t("cta.visita")}</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
