import { unstable_noStore as noStore } from "next/cache"
import { getTranslations } from "next-intl/server"
import { withFeedFallback } from "@/components/posts/feed-fallback"
import { muroFeedPage } from "@/components/posts/feed-pages"
import { PostFeed } from "@/components/posts/post-feed"

type Props = {
  routeId: string
  locale: string
}

async function RoutePublicationsContent({ routeId, locale }: Props) {
  noStore()
  const [initial, t] = await Promise.all([
    muroFeedPage({ scopeId: routeId, locale }),
    getTranslations({ locale, namespace: "MuroRoute" }),
  ])
  return (
    <div className="mt-8">
      <h3 className="mb-4 text-lg font-semibold text-foreground">
        {t("publicationsTitle")}
      </h3>
      <PostFeed
        initial={initial}
        source={{ feed: "muro", scopeId: routeId, locale }}
        emptyLabel={t("publicationsEmpty")}
      />
    </div>
  )
}

export const RoutePublications = withFeedFallback("muro", RoutePublicationsContent)
