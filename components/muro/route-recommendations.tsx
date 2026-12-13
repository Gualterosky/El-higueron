import { Sparkles } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { GradeBadge } from "@/components/grades/grade-badge"
import { Link } from "@/i18n/navigation"
import { GRADE_STYLES, routeLevel } from "@/lib/grades"
import {
  getRouteRecommendations,
  type RecommendationCategory,
} from "@/lib/muro/route-recommendations"
import { getMuroRoutePath, type MuroRouteMeta } from "@/lib/muro/routes"
import { cn } from "@/lib/utils"

type Props = {
  currentRouteId: MuroRouteMeta["id"]
  locale: string
  /** Ids of routes the visitor has already climbed, if that data is ever
   *  available (there is no login-linked ascent history today, so no caller
   *  passes this yet — kept so this component doesn't need to change when
   *  that feature lands). Already-completed routes are shown last within
   *  their category instead of being hidden. */
  completedRouteIds?: string[]
}

const CATEGORY_ORDER: RecommendationCategory[] = ["similar", "progression", "relax"]

/** Other routes to try. The routes have no photo of their own yet, so each card is its number on
 *  its difficulty colour (system_architecture.md, section 40). */
export async function RouteRecommendations({
  currentRouteId,
  locale,
  completedRouteIds,
}: Props) {
  const buckets = getRouteRecommendations(currentRouteId, { completedRouteIds })
  if (buckets.length === 0) return null

  const t = await getTranslations({ locale, namespace: "MuroRoute" })
  const bucketsByCategory = new Map(buckets.map((b) => [b.category, b.routes]))

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <Sparkles aria-hidden="true" className="h-5 w-5 text-forest" />
        <h3 className="text-lg font-semibold text-foreground">
          {t("recommendations.title")}
        </h3>
      </div>

      <div className="space-y-6">
        {CATEGORY_ORDER.map((category) => {
          const routes = bucketsByCategory.get(category)
          if (!routes?.length) return null

          return (
            <div key={category}>
              <p className="mb-3 text-sm font-medium uppercase tracking-wider text-forest">
                {t(`recommendations.${category}.title`)}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {routes.map((route) => {
                  const level = routeLevel(route.level)
                  return (
                    <Link
                      key={route.id}
                      href={getMuroRoutePath(route.id)}
                      className="group flex items-center gap-4 rounded-xl border border-border bg-card p-3 transition-colors hover:border-forest"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border font-title text-2xl",
                          GRADE_STYLES[level].chip,
                        )}
                      >
                        {String(route.number).padStart(2, "0")}
                      </span>
                      <span className="flex min-w-0 flex-col items-start gap-1">
                        <span className="font-title text-lg leading-tight text-forest">
                          {t(`${route.id}.routeName`)}
                        </span>
                        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <GradeBadge
                            grade={route.level === "Proyecto" ? t("proyecto") : route.level}
                            level={level}
                            className="px-2 py-0 text-xs"
                          />
                          {route.height}
                        </span>
                      </span>
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
