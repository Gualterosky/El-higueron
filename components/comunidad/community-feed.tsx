"use client"

import type { ReactNode } from "react"
import { Ban, Clock, MapPin, Users } from "lucide-react"
import { useTranslations } from "next-intl"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import {
  COMMUNITY_ACTIVITIES,
  type CommunityActivity,
  type CommunityDisplayStatus,
  type ExperienceLevel,
} from "@/lib/comunidad/shared"
import { ContactReveal } from "@/components/comunidad/contact-reveal"
import { LoadMore, useFeed } from "@/components/posts/use-feed"
import { feedTotal, type FeedPage, type FeedSource } from "@/lib/posts/feed-types"

export type CommunityFeedPost = {
  id: string
  activity: CommunityActivity
  eventDate: string
  displayStatus: CommunityDisplayStatus
  locationText: string
  level: ExperienceLevel | null
  gradeDetail: string | null
  logisticsTags: string[]
  maxParticipants: number | null
  notes: string | null
  authorName: string
  /** There is a contact to ask for: open plan and the author agreed to show it. */
  hasContact: boolean
  replies: ReactNode
}

type Props = {
  /** First page, built by the server. */
  initial: FeedPage<CommunityFeedPost>
  source: FeedSource
}

const STATUS_BADGE: Record<CommunityDisplayStatus, string> = {
  open: "border-forest/40 bg-forest/10 text-forest",
  expired: "border-muted-foreground/30 bg-muted text-muted-foreground",
  cancelled: "border-destructive/40 bg-destructive/10 text-destructive",
}

export function CommunityFeed({ initial, source }: Props) {
  const t = useTranslations("Comunidad.feed")
  const tActivities = useTranslations("Comunidad.activities")
  // Upcoming plans first, soonest first; past and cancelled ones at the bottom.
  // The database orders and counts them (lib/posts/public-feed.ts).
  const feed = useFeed(initial, source)
  const activeActivity = feed.filters.category

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <FilterButton
          active={!activeActivity}
          onClick={() => feed.setFilters({ tags: [] })}
          label={`${t("filterAll")} (${feedTotal(feed.counts)})`}
        />
        {COMMUNITY_ACTIVITIES.map((activity) => {
          const count = feed.counts[activity] ?? 0
          if (count === 0) return null
          return (
            <FilterButton
              key={activity}
              active={activeActivity === activity}
              onClick={() => feed.setFilters({ tags: [], category: activity })}
              label={`${tActivities(activity)} (${count})`}
            />
          )
        })}
      </div>

      {feed.posts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <div className="space-y-4" aria-busy={feed.pending}>
          {feed.posts.map((post) => (
            <CommunityCard key={post.id} post={post} />
          ))}
        </div>
      )}
      <LoadMore feed={feed} />
    </div>
  )
}

function CommunityCard({ post }: { post: CommunityFeedPost }) {
  const t = useTranslations("Comunidad.feed")
  const tActivities = useTranslations("Comunidad.activities")
  const tLevels = useTranslations("Comunidad.levels")
  const tTags = useTranslations("Comunidad.logisticsTags")
  const tStatus = useTranslations("Comunidad.eventStatus")

  return (
    <article
      className={cn(
        "space-y-3 rounded-xl border bg-white p-4",
        post.displayStatus === "open" ? "border-border/60" : "opacity-80"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-foreground">{post.authorName}</p>
            <Badge variant="outline" className="border-forest/40 text-forest">
              {tActivities(post.activity)}
            </Badge>
            {post.displayStatus !== "open" && (
              <Badge className={cn("gap-1 border", STATUS_BADGE[post.displayStatus])}>
                {post.displayStatus === "cancelled" ? (
                  <Ban className="h-3 w-3" />
                ) : (
                  <Clock className="h-3 w-3" />
                )}
                {tStatus(post.displayStatus)}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {post.eventDate}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {post.locationText || t("noLocation")}
            </span>
            {post.maxParticipants && (
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {t("maxParticipantsLabel", { count: post.maxParticipants })}
              </span>
            )}
          </div>
        </div>
      </div>

      {(post.level || post.gradeDetail) && (
        <p className="text-sm text-muted-foreground">
          {post.level && (
            <>
              <span className="font-medium text-foreground">{t("levelLabel")}:</span>{" "}
              {tLevels(post.level)}
            </>
          )}
          {post.level && post.gradeDetail && " · "}
          {post.gradeDetail}
        </p>
      )}

      {post.logisticsTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {post.logisticsTags.map((tag) => (
            <Badge key={tag} variant="outline" className="border-orange/40 text-orange-dark">
              {tTags(tag as Parameters<typeof tTags>[0])}
            </Badge>
          ))}
        </div>
      )}

      {post.notes && <p className="text-sm leading-relaxed text-muted-foreground">{post.notes}</p>}

      {post.displayStatus === "open" && post.hasContact ? (
        <ContactReveal postId={post.id} />
      ) : post.displayStatus !== "open" ? (
        <p className="text-xs italic text-muted-foreground">
          {post.displayStatus === "cancelled" ? t("cancelledNotice") : t("expiredNotice")}
        </p>
      ) : null}

      {post.replies}
    </article>
  )
}

function FilterButton({
  active,
  onClick,
  label,
}: {
  active: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? "border-forest bg-forest text-white"
          : "border-border text-muted-foreground hover:bg-muted/50"
      )}
    >
      {label}
    </button>
  )
}
