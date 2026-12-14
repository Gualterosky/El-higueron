"use client"

import { Fragment } from "react"
import type { EquipmentFeedItem } from "@/components/posts/feed-pages"
import { LoadMore, useFeed } from "@/components/posts/use-feed"
import type { FeedPage, FeedSource } from "@/lib/posts/feed-types"

export function EquipmentCommentList({
  initial,
  source,
  emptyLabel,
}: {
  initial: FeedPage<EquipmentFeedItem>
  source: FeedSource
  emptyLabel: string
}) {
  const feed = useFeed(initial, source)
  return (
    <div className="space-y-4">
      {feed.posts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {emptyLabel}
        </p>
      ) : (
        feed.posts.map((post) => <Fragment key={post.id}>{post.content}</Fragment>)
      )}
      <LoadMore feed={feed} />
    </div>
  )
}
