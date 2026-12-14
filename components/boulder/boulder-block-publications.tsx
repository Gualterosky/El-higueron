import { unstable_noStore as noStore } from "next/cache"
import { getTranslations } from "next-intl/server"
import { withFeedFallback } from "@/components/posts/feed-fallback"
import { boulderFeedPage } from "@/components/posts/feed-pages"
import { PostFeed } from "@/components/posts/post-feed"

type Props = {
  /** Id of the boulder this page is about, e.g. "BLDR01". */
  boulderId: string
  locale: string
}

async function BoulderBlockPublicationsContent({ boulderId, locale }: Props) {
  noStore()
  const [initial, t] = await Promise.all([
    boulderFeedPage({ scopeId: boulderId, locale }),
    getTranslations({ locale, namespace: "BoulderPost" }),
  ])
  return (
    <div className="mt-8">
      <h3 className="mb-4 text-lg font-semibold text-foreground">
        {t("publicationsTitle")}
      </h3>
      <PostFeed
        initial={initial}
        source={{ feed: "boulder", scopeId: boulderId, locale }}
        emptyLabel={t("publicationsEmpty")}
      />
    </div>
  )
}

export const BoulderBlockPublications = withFeedFallback("boulder", BoulderBlockPublicationsContent)
