import { unstable_noStore as noStore } from "next/cache"
import { getLocale } from "next-intl/server"
import { CommunityFeed } from "@/components/comunidad/community-feed"
import { withFeedFallback } from "@/components/posts/feed-fallback"
import { communityFeedPage } from "@/components/posts/feed-pages"

async function CommunityFeedSectionContent() {
  noStore()
  const [initial, locale] = await Promise.all([communityFeedPage({}), getLocale()])
  return <CommunityFeed initial={initial} source={{ feed: "comunidad", locale }} />
}

export const CommunityFeedSection = withFeedFallback("comunidad", CommunityFeedSectionContent)
