"use server"

import { z } from "zod"
import {
  boulderFeedPage, campingFeedPage, communityFeedPage, equipmentFeedPage, muroFeedPage,
} from "@/components/posts/feed-pages"
import { getHiddenSections } from "@/lib/site-settings"

// Route and boulder ids. No % or _: they reach a LIKE.
const id = z.string().regex(/^[A-Za-z0-9.-]{1,30}$/)

const requestSchema = z.object({
  feed: z.enum(["muro", "boulder", "camping", "comunidad", "equipos"]),
  scopeId: id.optional(),
  locale: z.enum(["es", "en"]),
  category: z.string().max(40).optional(),
  tags: z.array(id).max(50),
  offset: z.number().int().min(0).max(100_000),
})

const PAGES = {
  muro: muroFeedPage,
  boulder: boulderFeedPage,
  camping: campingFeedPage,
  comunidad: communityFeedPage,
  equipos: equipmentFeedPage,
}

/** "Load more" and the filters of the public lists. Anyone can call it, like the pages. */
export async function loadFeedAction(input: unknown) {
  const { feed, ...request } = requestSchema.parse(input)
  // The same switch of the panel that closes the page.
  if ((await getHiddenSections())[feed]) return { posts: [], counts: {} }
  return PAGES[feed](request)
}
