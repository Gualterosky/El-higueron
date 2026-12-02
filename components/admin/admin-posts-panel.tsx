"use client"

import { useMemo, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "@/i18n/navigation"
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  EyeOff,
  MessageSquare,
  Star,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePanelAction } from "@/hooks/use-panel-action"
import { cn } from "@/lib/utils"
import { formatDate } from "@/lib/format-date"
import type { ClimbPost, CampingPost, BoulderPost, EquipmentPost, PostReply } from "@/lib/db/schema"
import {
  POST_CATEGORIES,
  URGENCY_RANK,
  normalizePostCategory,
  type PostCategory,
  type UrgencyLevel,
} from "@/lib/posts/shared"
import { deletePostAction, updatePostStatusAction } from "@/lib/muro/post-actions"
import {
  deleteCampingPostAction,
  updateCampingPostStatusAction,
} from "@/lib/camping/post-actions"
import {
  deleteBoulderPostAction,
  updateBoulderPostStatusAction,
} from "@/lib/boulder/post-actions"
import {
  deleteEquipmentPostAction,
  updateEquipmentPostStatusAction,
} from "@/lib/equipos/post-actions"
import {
  deleteReplyAction,
  updateReplyStatusAction,
} from "@/lib/replies/reply-actions"
import { SocialEmbed } from "@/components/muro/social-embed"
import { PostMediaGallery } from "@/components/muro/post-media-gallery"

type TFunc = ReturnType<typeof useTranslations>
type AppRouter = ReturnType<typeof useRouter>

type Props = {
  initialPosts: ClimbPost[]
  initialCampingPosts: CampingPost[]
  initialBoulderPosts: BoulderPost[]
  initialEquipmentPosts: EquipmentPost[]
  initialReplies: PostReply[]
}

export function AdminPostsPanel({
  initialPosts,
  initialCampingPosts,
  initialBoulderPosts,
  initialEquipmentPosts,
  initialReplies,
}: Props) {
  const t = useTranslations("Panel.posts")
  const router = useRouter()

  // Group all replies by postId so each list can access them per post
  const repliesByPostId = Object.groupBy(initialReplies, (r) => r.postId)

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-forest">{t("title")}</h2>
        <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
      </div>

      <Tabs defaultValue="muro">
        <TabsList>
          <TabsTrigger value="muro">
            {t("tabs.muro")} ({initialPosts.length})
            <IncidentCountBadge count={countIncidents(initialPosts)} />
          </TabsTrigger>
          <TabsTrigger value="camping">
            {t("tabs.camping")} ({initialCampingPosts.length})
            <IncidentCountBadge count={countIncidents(initialCampingPosts)} />
          </TabsTrigger>
          <TabsTrigger value="boulder">
            {t("tabs.boulder")} ({initialBoulderPosts.length})
            <IncidentCountBadge count={countIncidents(initialBoulderPosts)} />
          </TabsTrigger>
          <TabsTrigger value="equipos">
            {t("tabs.equipos")} ({initialEquipmentPosts.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="muro" className="mt-4">
          <MuroPostsList
            initialPosts={initialPosts}
            repliesByPostId={repliesByPostId}
            t={t}
            router={router}
          />
        </TabsContent>

        <TabsContent value="camping" className="mt-4">
          <CampingPostsList
            initialPosts={initialCampingPosts}
            repliesByPostId={repliesByPostId}
            t={t}
            router={router}
          />
        </TabsContent>

        <TabsContent value="boulder" className="mt-4">
          <BoulderPostsList
            initialPosts={initialBoulderPosts}
            repliesByPostId={repliesByPostId}
            t={t}
            router={router}
          />
        </TabsContent>

        <TabsContent value="equipos" className="mt-4">
          <EquipmentPostsList
            initialPosts={initialEquipmentPosts}
            repliesByPostId={repliesByPostId}
            t={t}
            router={router}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ── Muro route label (post can be tagged with 0..n routes) ───────────────────

function formatPostRoutes(post: { routeId: string; routeIds?: string[] | null }, t: TFunc): string {
  const routes = post.routeIds?.length ? post.routeIds : post.routeId ? [post.routeId] : []
  return routes.length ? routes.join(", ") : t("noRoute")
}

// ── Boulder problem label (post can be tagged with 0..n problems) ────────────

function formatPostProblems(
  post: { boulderName: string; routeName: string; problemIds?: string[] | null },
  t: TFunc
): string {
  const problems = post.problemIds?.length
    ? post.problemIds
    : post.boulderName
      ? [post.routeName ? `${post.boulderName}-${post.routeName}` : post.boulderName]
      : []
  return problems.length ? problems.join(", ") : t("noRoute")
}

// ── Incident count badge (shown next to each tab trigger) ────────────────────

function countIncidents(posts: { category?: string | null }[]): number {
  return posts.filter((post) => normalizePostCategory(post.category ?? "review") === "incident").length
}

function IncidentCountBadge({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <Badge className="gap-1 border-transparent bg-destructive px-1.5 py-0 text-[10px] text-white">
      <AlertTriangle className="h-3 w-3" />
      {count}
    </Badge>
  )
}

// ── Priority sort (incidents first, most urgent first) ───────────────────────

function sortPostsByPriority<T extends { category?: string | null; urgencyLevel?: string | null }>(
  posts: T[]
): T[] {
  return posts
    .map((post, index) => ({ post, index }))
    .sort((a, b) => {
      const priorityA =
        a.post.category === "incident"
          ? 100 + (URGENCY_RANK[(a.post.urgencyLevel as UrgencyLevel) ?? "low"] ?? 0)
          : 0
      const priorityB =
        b.post.category === "incident"
          ? 100 + (URGENCY_RANK[(b.post.urgencyLevel as UrgencyLevel) ?? "low"] ?? 0)
          : 0
      if (priorityA !== priorityB) return priorityB - priorityA
      return a.index - b.index
    })
    .map(({ post }) => post)
}

// ── Category filter (all / incident / review / tip / question) ──────────────

function useCategoryFilter<T extends { category?: string | null; urgencyLevel?: string | null }>(
  posts: T[]
) {
  const [activeFilter, setActiveFilter] = useState<"all" | PostCategory>("all")

  const counts = useMemo(() => {
    const map = new Map<PostCategory, number>()
    for (const post of posts) {
      const category = normalizePostCategory(post.category ?? "review")
      map.set(category, (map.get(category) ?? 0) + 1)
    }
    return map
  }, [posts])

  const filteredPosts = useMemo(() => {
    const base =
      activeFilter === "all"
        ? posts
        : posts.filter((post) => normalizePostCategory(post.category ?? "review") === activeFilter)
    return sortPostsByPriority(base)
  }, [posts, activeFilter])

  return { activeFilter, setActiveFilter, counts, filteredPosts }
}

function CategoryFilterBar({
  activeFilter,
  onChange,
  counts,
  total,
}: {
  activeFilter: "all" | PostCategory
  onChange: (filter: "all" | PostCategory) => void
  counts: Map<PostCategory, number>
  total: number
}) {
  const t = useTranslations("PostCategories")

  return (
    <div className="flex flex-wrap gap-2">
      <CategoryFilterButton
        active={activeFilter === "all"}
        onClick={() => onChange("all")}
        label={`${t("filterAll")} (${total})`}
      />
      {POST_CATEGORIES.map((category) => {
        const count = counts.get(category) ?? 0
        if (count === 0) return null
        return (
          <CategoryFilterButton
            key={category}
            active={activeFilter === category}
            onClick={() => onChange(category)}
            label={`${t(`${category}.label`)} (${count})`}
            destructive={category === "incident"}
          />
        )
      })}
    </div>
  )
}

function CategoryFilterButton({
  active,
  onClick,
  label,
  destructive,
}: {
  active: boolean
  onClick: () => void
  label: string
  destructive?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? destructive
            ? "border-destructive bg-destructive text-white"
            : "border-forest bg-forest text-white"
          : "border-border text-muted-foreground hover:bg-muted/50"
      )}
    >
      {label}
    </button>
  )
}

// ── Muro posts list ──────────────────────────────────────────────────────────

type RepliesMap = Partial<Record<string, PostReply[]>>

function MuroPostsList({ initialPosts, repliesByPostId, t, router }: { initialPosts: ClimbPost[]; repliesByPostId: RepliesMap; t: TFunc; router: AppRouter }) {
  const locale = useLocale()
  const [posts, setPosts] = useState(initialPosts)
  const [, startTransition] = useTransition()
  const run = usePanelAction()
  const { activeFilter, setActiveFilter, counts, filteredPosts } = useCategoryFilter(posts)

  function handleStatus(id: string, status: "approved" | "hidden" | "pending") {
    startTransition(async () => {
      const result = await run(() => updatePostStatusAction(id, status))
      if (result.ok) {
        setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)))
        router.refresh()
      }
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const result = await run(() => deletePostAction(id))
      if (result.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== id))
        router.refresh()
      }
    })
  }

  if (posts.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
        {t("noResults")}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <CategoryFilterBar
        activeFilter={activeFilter}
        onChange={setActiveFilter}
        counts={counts}
        total={posts.length}
      />
      {filteredPosts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
          {t("noResults")}
        </p>
      ) : (
        filteredPosts.map((post) => (
          <article
            key={post.id}
            className={cn(
              "flex flex-col gap-4 rounded-xl border p-4 sm:p-5",
              post.category === "incident"
                ? "border-destructive/60 bg-destructive/5"
                : post.status === "pending"
                  ? "border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/10"
                  : "border-border/60 bg-beige/20"
            )}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium text-forest">{post.authorName}</h3>
                  <StatusBadge status={post.status as "pending" | "approved" | "hidden"} t={t} />
                  <PostCategoryBadge
                    category={normalizePostCategory(post.category)}
                    urgencyLevel={post.urgencyLevel as UrgencyLevel | null}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatPostRoutes(post, t)} · {post.ascentDate} · {t("submittedOn")}{" "}
                  {formatDate(post.createdAt, locale)}
                </p>
                {post.category === "review" && <StarRating rating={post.rating} />}
                <p className="text-sm leading-relaxed text-foreground">{post.comment}</p>
                {post.socialMediaUrl && (
                  <SocialEmbed url={post.socialMediaUrl} className="mt-1" />
                )}
                {post.mediaUrls && post.mediaUrls.length > 0 && (
                  <PostMediaGallery mediaUrls={post.mediaUrls} />
                )}
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium">{t("contactLabel")}:</span> {post.contactInfo}
                </p>
              </div>
              <PostActions
                status={post.status as "pending" | "approved" | "hidden"}
                onApprove={() => handleStatus(post.id, "approved")}
                onHide={() => handleStatus(post.id, "hidden")}
                onDelete={() => handleDelete(post.id)}
                t={t}
              />
            </div>
            <AdminRepliesSection
              postId={post.id}
              initialReplies={repliesByPostId[post.id] ?? []}
              router={router}
            />
          </article>
        ))
      )}
    </div>
  )
}

// ── Camping posts list ───────────────────────────────────────────────────────

function CampingPostsList({ initialPosts, repliesByPostId, t, router }: { initialPosts: CampingPost[]; repliesByPostId: RepliesMap; t: TFunc; router: AppRouter }) {
  const locale = useLocale()
  const [posts, setPosts] = useState(initialPosts)
  const [, startTransition] = useTransition()
  const run = usePanelAction()
  const { activeFilter, setActiveFilter, counts, filteredPosts } = useCategoryFilter(posts)

  function handleStatus(id: string, status: "approved" | "hidden" | "pending") {
    startTransition(async () => {
      const result = await run(() => updateCampingPostStatusAction(id, status))
      if (result.ok) {
        setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)))
        router.refresh()
      }
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const result = await run(() => deleteCampingPostAction(id))
      if (result.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== id))
        router.refresh()
      }
    })
  }

  if (posts.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
        {t("noResults")}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <CategoryFilterBar
        activeFilter={activeFilter}
        onChange={setActiveFilter}
        counts={counts}
        total={posts.length}
      />
      {filteredPosts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
          {t("noResults")}
        </p>
      ) : (
        filteredPosts.map((post) => (
          <article
            key={post.id}
            className={cn(
              "flex flex-col gap-4 rounded-xl border p-4 sm:p-5",
              post.category === "incident"
                ? "border-destructive/60 bg-destructive/5"
                : post.status === "pending"
                  ? "border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/10"
                  : "border-border/60 bg-beige/20"
            )}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium text-forest">{post.authorName}</h3>
                  <StatusBadge status={post.status as "pending" | "approved" | "hidden"} t={t} />
                  <PostCategoryBadge
                    category={normalizePostCategory(post.category)}
                    urgencyLevel={post.urgencyLevel as UrgencyLevel | null}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  {post.visitDate} · {t("submittedOn")}{" "}
                  {formatDate(post.createdAt, locale)}
                </p>
                {post.category === "review" && <StarRating rating={post.rating} />}
                <p className="text-sm leading-relaxed text-foreground">{post.comment}</p>
                {post.socialMediaUrl && (
                  <SocialEmbed url={post.socialMediaUrl} className="mt-1" />
                )}
                {post.mediaUrls && post.mediaUrls.length > 0 && (
                  <PostMediaGallery mediaUrls={post.mediaUrls} />
                )}
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium">{t("contactLabel")}:</span> {post.contactInfo}
                </p>
              </div>
              <PostActions
                status={post.status as "pending" | "approved" | "hidden"}
                onApprove={() => handleStatus(post.id, "approved")}
                onHide={() => handleStatus(post.id, "hidden")}
                onDelete={() => handleDelete(post.id)}
                t={t}
              />
            </div>
            <AdminRepliesSection
              postId={post.id}
              initialReplies={repliesByPostId[post.id] ?? []}
              router={router}
            />
          </article>
        ))
      )}
    </div>
  )
}

// ── Boulder posts list ───────────────────────────────────────────────────────

function BoulderPostsList({ initialPosts, repliesByPostId, t, router }: { initialPosts: BoulderPost[]; repliesByPostId: RepliesMap; t: TFunc; router: AppRouter }) {
  const locale = useLocale()
  const [posts, setPosts] = useState(initialPosts)
  const [, startTransition] = useTransition()
  const run = usePanelAction()
  const { activeFilter, setActiveFilter, counts, filteredPosts } = useCategoryFilter(posts)

  function handleStatus(id: string, status: "approved" | "hidden" | "pending") {
    startTransition(async () => {
      const result = await run(() => updateBoulderPostStatusAction(id, status))
      if (result.ok) {
        setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)))
        router.refresh()
      }
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const result = await run(() => deleteBoulderPostAction(id))
      if (result.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== id))
        router.refresh()
      }
    })
  }

  if (posts.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
        {t("noResults")}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <CategoryFilterBar
        activeFilter={activeFilter}
        onChange={setActiveFilter}
        counts={counts}
        total={posts.length}
      />
      {filteredPosts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
          {t("noResults")}
        </p>
      ) : (
        filteredPosts.map((post) => (
          <article
            key={post.id}
            className={cn(
              "flex flex-col gap-4 rounded-xl border p-4 sm:p-5",
              post.category === "incident"
                ? "border-destructive/60 bg-destructive/5"
                : post.status === "pending"
                  ? "border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/10"
                  : "border-border/60 bg-beige/20"
            )}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium text-forest">{post.authorName}</h3>
                  <StatusBadge status={post.status as "pending" | "approved" | "hidden"} t={t} />
                  <PostCategoryBadge
                    category={normalizePostCategory(post.category)}
                    urgencyLevel={post.urgencyLevel as UrgencyLevel | null}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatPostProblems(post, t)} · {post.visitDate} · {t("submittedOn")}{" "}
                  {formatDate(post.createdAt, locale)}
                </p>
                {post.category === "review" && <StarRating rating={post.rating} />}
                <p className="text-sm leading-relaxed text-foreground">{post.comment}</p>
                {post.socialMediaUrl && (
                  <SocialEmbed url={post.socialMediaUrl} className="mt-1" />
                )}
                {post.mediaUrls && post.mediaUrls.length > 0 && (
                  <PostMediaGallery mediaUrls={post.mediaUrls} />
                )}
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium">{t("contactLabel")}:</span> {post.contactInfo}
                </p>
              </div>
              <PostActions
                status={post.status as "pending" | "approved" | "hidden"}
                onApprove={() => handleStatus(post.id, "approved")}
                onHide={() => handleStatus(post.id, "hidden")}
                onDelete={() => handleDelete(post.id)}
                t={t}
              />
            </div>
            <AdminRepliesSection
              postId={post.id}
              initialReplies={repliesByPostId[post.id] ?? []}
              router={router}
            />
          </article>
        ))
      )}
    </div>
  )
}

// ── Equipment posts list (simplified: no category/urgency, always a review) ──

function EquipmentPostsList({ initialPosts, repliesByPostId, t, router }: { initialPosts: EquipmentPost[]; repliesByPostId: RepliesMap; t: TFunc; router: AppRouter }) {
  const locale = useLocale()
  const [posts, setPosts] = useState(initialPosts)
  const [, startTransition] = useTransition()
  const run = usePanelAction()

  function handleStatus(id: string, status: "approved" | "hidden" | "pending") {
    startTransition(async () => {
      const result = await run(() => updateEquipmentPostStatusAction(id, status))
      if (result.ok) {
        setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)))
        router.refresh()
      }
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const result = await run(() => deleteEquipmentPostAction(id))
      if (result.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== id))
        router.refresh()
      }
    })
  }

  if (posts.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
        {t("noResults")}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {posts.map((post) => (
        <article
          key={post.id}
          className={cn(
            "flex flex-col gap-4 rounded-xl border p-4 sm:p-5",
            post.status === "pending"
              ? "border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/10"
              : "border-border/60 bg-beige/20"
          )}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-medium text-forest">{post.authorName}</h3>
                <StatusBadge status={post.status as "pending" | "approved" | "hidden"} t={t} />
              </div>
              <p className="text-sm text-muted-foreground">
                {t("submittedOn")} {formatDate(post.createdAt, locale)}
              </p>
              <StarRating rating={post.rating} />
              <p className="text-sm leading-relaxed text-foreground">{post.comment}</p>
              <p className="text-xs text-muted-foreground">
                <span className="font-medium">{t("contactLabel")}:</span> {post.contactInfo}
              </p>
            </div>
            <PostActions
              status={post.status as "pending" | "approved" | "hidden"}
              onApprove={() => handleStatus(post.id, "approved")}
              onHide={() => handleStatus(post.id, "hidden")}
              onDelete={() => handleDelete(post.id)}
              t={t}
            />
          </div>
          <AdminRepliesSection
            postId={post.id}
            initialReplies={repliesByPostId[post.id] ?? []}
            router={router}
          />
        </article>
      ))}
    </div>
  )
}

// ── Inline replies section (inside each post card) ───────────────────────────

function AdminRepliesSection({ initialReplies, router }: { postId: string; initialReplies: PostReply[]; router: AppRouter }) {
  const locale = useLocale()
  const t = useTranslations("Panel.replies")
  const [replies, setReplies] = useState(initialReplies)
  const [expanded, setExpanded] = useState(false)
  const [, startTransition] = useTransition()
  const run = usePanelAction()

  function handleStatus(id: string, status: "approved" | "hidden" | "pending") {
    startTransition(async () => {
      const result = await run(() => updateReplyStatusAction(id, status))
      if (result.ok) {
        setReplies((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
        router.refresh()
      }
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const result = await run(() => deleteReplyAction(id))
      if (result.ok) {
        setReplies((prev) => prev.filter((r) => r.id !== id))
        router.refresh()
      }
    })
  }

  return (
    <div className="border-t border-border/40 pt-2">
      {replies.length === 0 ? (
        <p className="text-xs text-muted-foreground/50">{t("noResults")}</p>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex w-full items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>{t("count", { count: replies.length })}</span>
            {expanded ? (
              <ChevronUp className="ml-auto h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="ml-auto h-3.5 w-3.5" />
            )}
          </button>

          {expanded && (
            <div className="mt-2 space-y-2 border-l-2 border-border/50 pl-3">
              {replies.map((reply) => (
                <div
                  key={reply.id}
                  className={cn(
                    "flex items-start justify-between gap-2 rounded-lg bg-background/60 px-2 py-1.5",
                    reply.status === "hidden" && "opacity-50"
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-foreground">
                        {reply.authorName}
                      </span>
                      <StatusBadge
                        status={reply.status as "pending" | "approved" | "hidden"}
                        t={t}
                        small
                      />
                      <span className="text-xs text-muted-foreground">
                        {formatDate(reply.createdAt, locale)}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {reply.comment}
                    </p>
                    <p className="text-xs text-muted-foreground/60">
                      <span className="font-medium">{t("contactLabel")}:</span>{" "}
                      {reply.contactInfo}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => handleStatus(reply.id, "approved")}
                      disabled={reply.status === "approved"}
                      aria-label={t("approve")}
                    >
                      <Check className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => handleStatus(reply.id, "hidden")}
                      disabled={reply.status === "hidden"}
                      aria-label={t("hide")}
                    >
                      <EyeOff className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive"
                      onClick={() => handleDelete(reply.id)}
                      aria-label={t("delete")}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ── Shared sub-components ────────────────────────────────────────────────────

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={cn(
            "h-3.5 w-3.5",
            s <= rating ? "fill-orange text-orange" : "text-muted-foreground/30"
          )}
        />
      ))}
    </div>
  )
}

function StatusBadge({ status, t, small }: { status: "pending" | "approved" | "hidden"; t: TFunc; small?: boolean }) {
  return (
    <Badge
      variant={
        status === "approved" ? "default" : status === "hidden" ? "secondary" : "outline"
      }
      className={cn(
        status === "approved"
          ? "border-transparent bg-forest text-white"
          : status === "pending"
            ? "border-amber-400 bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
            : undefined,
        small && "px-1.5 py-0 text-[10px]"
      )}
    >
      {t(`status.${status}`)}
    </Badge>
  )
}

function PostCategoryBadge({
  category,
  urgencyLevel,
}: {
  category: PostCategory
  urgencyLevel: UrgencyLevel | null
}) {
  const t = useTranslations("PostCategories")
  if (!category || category === "review") return null

  if (category === "incident") {
    return (
      <Badge className="gap-1 border-transparent bg-destructive text-white">
        <AlertTriangle className="h-3 w-3" />
        {t("incident.label")}
        {urgencyLevel && ` · ${t(`urgency.${urgencyLevel}`)}`}
      </Badge>
    )
  }

  return (
    <Badge variant="outline" className="border-forest/40 text-forest">
      {t(`${category}.label`)}
    </Badge>
  )
}

type PostActionsProps = {
  status: "pending" | "approved" | "hidden"
  onApprove: () => void
  onHide: () => void
  onDelete: () => void
    t: TFunc
}

function PostActions({ status, onApprove, onHide, onDelete, t }: PostActionsProps) {
  return (
    <div className="flex shrink-0 gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onApprove}
        disabled={status === "approved"}
        aria-label={t("approve")}
      >
        <Check className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onHide}
        disabled={status === "hidden"}
        aria-label={t("hide")}
      >
        <EyeOff className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onDelete}
        aria-label={t("delete")}
        className="text-destructive"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  )
}
