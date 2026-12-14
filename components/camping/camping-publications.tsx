import { unstable_noStore as noStore } from "next/cache"
import { getTranslations } from "next-intl/server"
import { CommunityCtaBanner } from "@/components/comunidad/community-cta-banner"
import { withFeedFallback } from "@/components/posts/feed-fallback"
import { campingFeedPage } from "@/components/posts/feed-pages"
import { PostFeed } from "@/components/posts/post-feed"

async function CampingPublicationsContent({ locale }: { locale: string }) {
  noStore()
  const [initial, t] = await Promise.all([
    campingFeedPage({}),
    getTranslations({ locale, namespace: "CampingPost" }),
  ])
  return (
    <div className="mt-8">
      <h3 className="mb-4 text-lg font-semibold text-foreground">
        {t("publicationsTitle")}
      </h3>
      <PostFeed initial={initial} source={{ feed: "camping", locale }} emptyLabel={t("publicationsEmpty")} />
      <CommunityCtaBanner locale={locale} activity="camping" />
    </div>
  )
}

export const CampingPublications = withFeedFallback("camping", CampingPublicationsContent)
