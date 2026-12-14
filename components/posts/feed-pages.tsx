import { Star } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import { BOULDERS, getBoulderBaseId, getBoulderProblemId } from "@/lib/boulder/boulders"
import { getCommunityDisplayStatus, isCommunityActivity, isContactVisible, isExperienceLevel } from "@/lib/comunidad/shared"
import { getMuroRoutePath, getRouteBaseId, getRouteSubLevel } from "@/lib/muro/routes"
import type { FeedFilters, FeedPage, FeedSource } from "@/lib/posts/feed-types"
import {
  getBoulderFeed, getCampingFeed, getCommunityFeed, getEquipmentFeed, getMuroFeed,
} from "@/lib/posts/public-feed"
import { normalizePostCategory, type PostCategory, type PostType, type UrgencyLevel } from "@/lib/posts/shared"
import { getApprovedRepliesByPosts } from "@/lib/replies/reply-queries"
import { SocialEmbed } from "@/components/muro/social-embed"
import { PostMediaGallery } from "@/components/muro/post-media-gallery"
import { PostRepliesSection } from "@/components/posts/post-reply-section"
import type { FeedPost } from "@/components/posts/post-feed"
import type { CommunityFeedPost } from "@/components/comunidad/community-feed"

/**
 * One page of each public list, already rendered: the first one comes with the
 * page and the next ones from loadFeedAction.
 */

type PageRequest = Partial<FeedFilters> & { offset?: number }
type PostRequest = Pick<FeedSource, "scopeId" | "locale"> & PageRequest

/** Replies of the posts on this page only, ready to hang under each one. */
async function repliesFor(postType: PostType, rows: { id: string }[]) {
  const replies = await getApprovedRepliesByPosts(postType, rows.map((row) => row.id))
  const byPost = Object.groupBy(replies, (reply) => reply.postId)
  return function repliesOf(postId: string) {
    return <PostRepliesSection postId={postId} postType={postType} initialReplies={byPost[postId] ?? []} />
  }
}

/** The route or boulder of the page, narrowed by what the visitor picked. */
const feedIds = ({ scopeId, tags }: PostRequest) => (tags?.length ? tags : scopeId ? [scopeId] : [])

function media(post: { socialMediaUrl: string | null; mediaUrls: string[] | null }) {
  return (
    <>
      {post.socialMediaUrl && <SocialEmbed url={post.socialMediaUrl} className="mt-1" />}
      {post.mediaUrls && post.mediaUrls.length > 0 && <PostMediaGallery mediaUrls={post.mediaUrls} />}
    </>
  )
}

function baseFields(post: {
  id: string; category: string; urgencyLevel: string | null; rating: number; authorName: string; comment: string
}) {
  return {
    id: post.id,
    category: normalizePostCategory(post.category),
    urgencyLevel: post.urgencyLevel as UrgencyLevel | null,
    rating: post.rating,
    authorName: post.authorName,
    comment: post.comment,
  }
}

export async function muroFeedPage(request: PostRequest): Promise<FeedPage<FeedPost>> {
  const { rows, counts } = await getMuroFeed({
    ids: feedIds(request), category: request.category as PostCategory | undefined, offset: request.offset,
  })
  const [replies, t, tMuro] = await Promise.all([
    repliesFor("muro", rows),
    getTranslations({ locale: request.locale, namespace: "MuroRoute" }),
    getTranslations({ locale: request.locale, namespace: "Muro" }),
  ])

  const routeName = (baseId: string) => {
    try {
      return t(`${baseId}.routeName` as Parameters<typeof t>[0])
    } catch {
      return baseId
    }
  }

  const posts = rows.map((post) => {
    // The page of one route only needs the level; the general list names every route.
    const meta = () => {
      if (request.scopeId) {
        const level = getRouteSubLevel(post.routeId)
        return (
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground">{post.ascentDate}</p>
            {level && (
              <span className="rounded-full bg-forest/10 px-2 py-0.5 text-xs font-medium text-forest">{level}</span>
            )}
          </div>
        )
      }
      // Prefer the multi-route field; rows from before it only have routeId (see schema.ts).
      const taggedValues = post.routeIds?.length ? post.routeIds : post.routeId ? [post.routeId] : []
      return (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted-foreground">{post.ascentDate}</p>
          {taggedValues.length > 0 ? (
            taggedValues.map((value) => {
              const baseId = getRouteBaseId(value)
              const subLevel = getRouteSubLevel(value)
              return (
                <Link
                  key={value}
                  href={getMuroRoutePath(baseId)}
                  className="rounded-full bg-forest/10 px-2 py-0.5 text-xs font-medium text-forest transition-colors hover:bg-forest/20"
                >
                  {routeName(baseId)}
                  {subLevel ? ` ${subLevel}` : ""}
                </Link>
              )
            })
          ) : (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {tMuro("posts.noRoute")}
            </span>
          )}
        </div>
      )
    }
    return { ...baseFields(post), meta: meta(), media: media(post), replies: replies(post.id) }
  })
  return { posts, counts }
}

export async function boulderFeedPage(request: PostRequest): Promise<FeedPage<FeedPost>> {
  const { rows, counts } = await getBoulderFeed({
    ids: feedIds(request), category: request.category as PostCategory | undefined, offset: request.offset,
  })
  const [replies, tRoute, tBoulder] = await Promise.all([
    repliesFor("boulder", rows),
    getTranslations({ locale: request.locale, namespace: "BoulderRoute" }),
    getTranslations({ locale: request.locale, namespace: "Boulder" }),
  ])

  const boulderName = (baseId: string) => {
    try {
      return tRoute(`${baseId}.name` as Parameters<typeof tRoute>[0])
    } catch {
      return baseId
    }
  }
  const tagColors = request.scopeId
    ? "bg-orange/10 text-orange-dark hover:bg-orange/20"
    : "bg-forest/10 text-forest hover:bg-forest/20"

  const posts = rows.map((post) => {
    // Prefer the multi-problem field; rows from before it only have the
    // boulderName/routeName pair (see schema.ts).
    const taggedValues = post.problemIds?.length
      ? post.problemIds
      : post.boulderName
        ? [post.routeName ? `${post.boulderName}-${post.routeName}` : post.boulderName]
        : []
    const meta = (
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-muted-foreground">{post.visitDate}</p>
        {taggedValues.length > 0 ? (
          taggedValues.map((value) => {
            const baseId = getBoulderBaseId(value)
            const problemId = getBoulderProblemId(value)
            // Legacy free-text rows may not match any boulder: no link for them.
            return BOULDERS.some((boulder) => boulder.id === baseId) ? (
              <Link
                key={value}
                href={`/boulder/${baseId}`}
                className={cn("rounded-full px-2 py-0.5 text-xs font-medium transition-colors", tagColors)}
              >
                {boulderName(baseId)}
                {problemId ? ` · ${problemId}` : ""}
              </Link>
            ) : (
              <span key={value} className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {value}
              </span>
            )
          })
        ) : (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {request.scopeId ? post.routeName : tBoulder("posts.noBoulder")}
          </span>
        )}
      </div>
    )
    return { ...baseFields(post), meta, media: media(post), replies: replies(post.id) }
  })
  return { posts, counts }
}

export async function campingFeedPage(request: PageRequest): Promise<FeedPage<FeedPost>> {
  const { rows, counts } = await getCampingFeed({
    category: request.category as PostCategory | undefined, offset: request.offset,
  })
  const replies = await repliesFor("camping", rows)
  return {
    counts,
    posts: rows.map((post) => ({
      ...baseFields(post),
      meta: <p className="text-xs text-muted-foreground">{post.visitDate}</p>,
      media: media(post),
      replies: replies(post.id),
    })),
  }
}

export async function communityFeedPage(request: PageRequest): Promise<FeedPage<CommunityFeedPost>> {
  const { rows, counts } = await getCommunityFeed({ activity: request.category, offset: request.offset })
  const replies = await repliesFor("comunidad", rows)
  return {
    counts,
    posts: rows.map((post) => {
      const displayStatus = getCommunityDisplayStatus(post)
      return {
        id: post.id,
        activity: isCommunityActivity(post.activity) ? post.activity : "otro",
        eventDate: post.eventDate,
        displayStatus,
        locationText: post.locationText,
        level: post.level && isExperienceLevel(post.level) ? post.level : null,
        gradeDetail: post.gradeDetail,
        logisticsTags: post.logisticsTags ?? [],
        maxParticipants: post.maxParticipants,
        notes: post.notes,
        authorName: post.authorName,
        // The contact itself is not sent: only whether there is one to ask for (open plan with the
        // author's consent). It is read with revealCommunityContactAction when someone clicks.
        hasContact: isContactVisible(displayStatus) && Boolean(post.publicContactConsentAt),
        replies: replies(post.id),
      }
    }),
  }
}

export type EquipmentFeedItem = { id: string; content: React.ReactNode }

export async function equipmentFeedPage(request: PageRequest): Promise<FeedPage<EquipmentFeedItem>> {
  const { rows, counts } = await getEquipmentFeed({ offset: request.offset })
  const replies = await repliesFor("equipos", rows)
  return {
    counts,
    posts: rows.map((post) => ({
      id: post.id,
      content: (
        <article className="space-y-3 rounded-xl border border-border/60 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-medium text-foreground">{post.authorName}</p>
            <div className="flex shrink-0 gap-0.5">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={cn("h-4 w-4", s <= post.rating ? "fill-orange text-orange" : "text-muted-foreground/30")}
                />
              ))}
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">{post.comment}</p>
          {replies(post.id)}
        </article>
      ),
    })),
  }
}
