import { unstable_noStore as noStore } from "next/cache"
import { getTranslations } from "next-intl/server"
import { BOULDERS } from "@/lib/boulder/boulders"
import { CommunityCtaBanner } from "@/components/comunidad/community-cta-banner"
import { withFeedFallback } from "@/components/posts/feed-fallback"
import { boulderFeedPage } from "@/components/posts/feed-pages"
import { PostFeed } from "@/components/posts/post-feed"

/** Aggregated view of the boulder posts across all 4 boulders, shown on the main
 *  /boulder page, with a boulder filter (mirrors AllRoutesPublications). */
async function BoulderPublicationsContent({ locale }: { locale: string }) {
  noStore()
  const [initial, t, tRoute, tBoulder] = await Promise.all([
    boulderFeedPage({ locale }),
    getTranslations({ locale, namespace: "BoulderPost" }),
    getTranslations({ locale, namespace: "BoulderRoute" }),
    getTranslations({ locale, namespace: "Boulder" }),
  ])

  const boulderName = (baseId: string) => {
    try {
      return tRoute(`${baseId}.name` as Parameters<typeof tRoute>[0])
    } catch {
      return baseId
    }
  }

  return (
    <div>
      <h3 className="mb-4 text-lg font-semibold text-foreground">
        {t("publicationsTitle")}
      </h3>
      <PostFeed
        initial={initial}
        source={{ feed: "boulder", locale }}
        emptyLabel={t("publicationsEmpty")}
        routeFilters={BOULDERS.map((boulder) => ({
          id: boulder.id,
          label: `${boulder.number}. ${boulderName(boulder.id)}`,
        }))}
        routeFilterLabel={tBoulder("posts.routeFilterLabel")}
        routeFilterPlaceholder={tBoulder("posts.routeFilterPlaceholder")}
      />
      <CommunityCtaBanner locale={locale} activity="boulder" />
    </div>
  )
}

export const BoulderPublications = withFeedFallback("boulder", BoulderPublicationsContent)
