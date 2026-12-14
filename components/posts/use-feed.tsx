"use client"

import { useRef, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { loadFeedAction } from "@/components/posts/feed-actions"
import { feedTotal, type FeedFilters, type FeedPage, type FeedSource } from "@/lib/posts/feed-types"

/**
 * State of a public list. Until the visitor filters or asks for more, it shows
 * the page sent by the server; after that, what the action returns.
 */
export function useFeed<T extends { id: string }>(initial: FeedPage<T>, source: FeedSource) {
  const [shown, setShown] = useState<{ filters: FeedFilters; page: FeedPage<T> | null }>({
    filters: { tags: [] },
    page: null,
  })
  /** What the buttons show as chosen, ahead of the answer. */
  const [filters, setFilters] = useState<FeedFilters>(shown.filters)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()
  const lastRequest = useRef(0)
  const page = shown.page ?? initial

  function load(next: FeedFilters, offset: number) {
    const request = ++lastRequest.current
    setFilters(next)
    setFailed(false)
    startTransition(async () => {
      try {
        const answer = (await loadFeedAction({ ...source, ...next, offset })) as unknown as FeedPage<T>
        if (request !== lastRequest.current) return
        // A post published meanwhile moves the others down: skip the repeated ones.
        const known = new Set(page.posts.map((post) => post.id))
        const posts = offset === 0
          ? answer.posts
          : [...page.posts, ...answer.posts.filter((post) => !known.has(post.id))]
        setShown({ filters: next, page: { posts, counts: answer.counts } })
      } catch (error) {
        console.error("[feed] could not load:", error)
        if (request !== lastRequest.current) return
        setFilters(shown.filters)
        setFailed(true)
      }
    })
  }

  return {
    posts: page.posts,
    counts: page.counts,
    filters,
    pending,
    failed,
    hasMore: page.posts.length < feedTotal(page.counts, shown.filters.category),
    setFilters: (next: FeedFilters) => load(next, 0),
    loadMore: () => load(shown.filters, page.posts.length),
  }
}

export function LoadMore({ feed }: { feed: ReturnType<typeof useFeed> }) {
  const t = useTranslations("Feed")
  return (
    <div className="flex flex-col items-center gap-2 empty:hidden">
      {feed.failed && (
        <p role="alert" className="text-sm text-destructive">
          {t("loadError")}
        </p>
      )}
      {feed.hasMore && (
        <Button type="button" variant="outline" disabled={feed.pending} onClick={feed.loadMore}>
          {t("loadMore")}
        </Button>
      )}
    </div>
  )
}
