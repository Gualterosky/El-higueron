import { unstable_noStore as noStore } from "next/cache"
import { getTranslations } from "next-intl/server"
import { EquipmentCommentList } from "@/components/equipos/equipment-comment-list"
import { withFeedFallback } from "@/components/posts/feed-fallback"
import { equipmentFeedPage } from "@/components/posts/feed-pages"

async function EquipmentCommentsContent({ locale }: { locale: string }) {
  noStore()
  const [initial, t] = await Promise.all([
    equipmentFeedPage({}),
    getTranslations({ locale, namespace: "EquipmentPost" }),
  ])
  return (
    <EquipmentCommentList
      initial={initial}
      source={{ feed: "equipos", locale }}
      emptyLabel={t("publicationsEmpty")}
    />
  )
}

export const EquipmentComments = withFeedFallback("equipos", EquipmentCommentsContent)
