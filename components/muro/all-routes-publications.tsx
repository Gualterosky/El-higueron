import { unstable_noStore as noStore } from "next/cache"
import { getTranslations } from "next-intl/server"
import { MURO_ROUTES } from "@/lib/muro/routes"
import { CommunityCtaBanner } from "@/components/comunidad/community-cta-banner"
import { withFeedFallback } from "@/components/posts/feed-fallback"
import { muroFeedPage } from "@/components/posts/feed-pages"
import { PostFeed } from "@/components/posts/post-feed"

/** Aggregated view of the muro posts across all 15 routes, shown on the main
 *  /muro page. Unlike `RoutePublications` (scoped to one route), this adds a
 *  route filter and links each post back to the route(s) it's about. */
async function AllRoutesPublicationsContent({ locale }: { locale: string }) {
  noStore()
  const [initial, t, tMuro] = await Promise.all([
    muroFeedPage({ locale }),
    getTranslations({ locale, namespace: "MuroRoute" }),
    getTranslations({ locale, namespace: "Muro" }),
  ])

  const routeName = (baseId: string) => {
    try {
      return t(`${baseId}.routeName` as Parameters<typeof t>[0])
    } catch {
      return baseId
    }
  }

  return (
    <div>
      <PostFeed
        initial={initial}
        source={{ feed: "muro", locale }}
        emptyLabel={tMuro("posts.empty")}
        routeFilters={MURO_ROUTES.map((route) => ({
          id: route.id,
          label: `${route.number}. ${routeName(route.id)}`,
        }))}
        routeFilterLabel={tMuro("posts.routeFilterLabel")}
        routeFilterPlaceholder={tMuro("posts.routeFilterPlaceholder")}
      />
      <CommunityCtaBanner locale={locale} activity="escalada_deportiva" />
    </div>
  )
}

export const AllRoutesPublications = withFeedFallback("muro", AllRoutesPublicationsContent)
