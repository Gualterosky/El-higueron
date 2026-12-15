import { z } from "zod"
import { pastOrTodayDateSchema } from "@/lib/date"
import { boundedArray } from "@/lib/validation"

/**
 * Validation primitives shared by the three post flows (muro, camping, boulder)
 * and by replies. Keeping them here avoids the schemas drifting apart.
 */

export const POST_STATUSES = ["pending", "approved", "hidden"] as const

/** Answer of the public forms: the screen translates the code. */
export type SubmitResult = { ok: true } | { ok: false; error: "validation" | "rate_limited" | "failed" }

export type PostStatus = (typeof POST_STATUSES)[number]

export const postStatusSchema = z.enum(POST_STATUSES)

/** The post families a reply can be attached to. */
export const POST_TYPES = ["muro", "camping", "boulder", "equipos", "comunidad"] as const

export type PostType = (typeof POST_TYPES)[number]

export const postTypeSchema = z.enum(POST_TYPES)

/**
 * Category selected by the visitor when filling out a post form. Drives which
 * extra fields are shown/required (rating for "review", urgency for "incident")
 * and how the post is prioritized/filtered in the public feed and admin panel.
 *
 * "suggestion" existed as its own category until 2026-09 and was merged into
 * "review": a visitor's opinion and their suggestions for improvement are the
 * same kind of feedback, so having two separate buttons in the form was
 * confusing. `normalizePostCategory` below keeps any already-stored
 * "suggestion" rows rendering correctly as "review".
 */
export const POST_CATEGORIES = ["incident", "review", "tip", "question"] as const

export type PostCategory = (typeof POST_CATEGORIES)[number]

export const postCategorySchema = z.enum(POST_CATEGORIES)

/**
 * `category` is stored as a free-text column (see schema.ts note), so any
 * value read from the DB must be treated as untrusted. This also maps the
 * retired "suggestion" category to "review" for posts created before the
 * 2026-09 merge, and falls back to "review" for any other unexpected value.
 */
export function normalizePostCategory(value: string): PostCategory {
  if ((POST_CATEGORIES as readonly string[]).includes(value)) return value as PostCategory
  return "review"
}

/** Only "review" posts carry a star rating; the rest store 0 (not applicable). */
export const CATEGORY_REQUIRES_RATING: PostCategory = "review"

/** Only "incident" posts carry an urgency level. */
export const CATEGORY_REQUIRES_URGENCY: PostCategory = "incident"

export const URGENCY_LEVELS = ["low", "medium", "high", "critical"] as const

export type UrgencyLevel = (typeof URGENCY_LEVELS)[number]

export const urgencyLevelSchema = z.enum(URGENCY_LEVELS)

/** Higher rank sorts first when prioritizing incidents. */
export const URGENCY_RANK: Record<UrgencyLevel, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
}

export const postIdSchema = z.string().trim().min(1).max(100)

/** Validates the two arguments of every moderation action. */
export function isValidModeration(id: unknown, status: unknown): boolean {
  return postIdSchema.safeParse(id).success && postStatusSchema.safeParse(status).success
}

/** Optional social embed link. Only https is allowed to avoid javascript:/data: URLs. */
export const httpsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value === "" || /^https:\/\//i.test(value), {
    message: "invalid_url",
  })
  .optional()
  .nullable()

const CLOUDINARY_CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME

/** Only files uploaded by MediaUploader to this site's Cloudinary account. Any
 *  other URL would make every visitor's browser call a server chosen by whoever
 *  wrote the post. */
function isOwnMediaUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === "https:" &&
      url.hostname === "res.cloudinary.com" &&
      (!CLOUDINARY_CLOUD || url.pathname.startsWith(`/${CLOUDINARY_CLOUD}/`))
    )
  } catch {
    return false
  }
}

/** Cloudinary URLs produced by MediaUploader: max 3 images + 1 video. */
export const mediaUrlsSchema = boundedArray(
  z.string().trim().max(500).refine(isOwnMediaUrl, "invalid_media_url"),
  4,
)
  .optional()
  .nullable()

/** Fields shared by the muro, camping and boulder review forms. */
export const experiencePostFields = {
  authorName: z.string().trim().min(2).max(100),
  category: postCategorySchema,
  comment: z.string().trim().min(5).max(2000),
  contactInfo: z.string().trim().min(3).max(200),
  rating: z.number().int().min(0).max(5),
  urgencyLevel: urgencyLevelSchema.optional().nullable(),
  socialMediaUrl: httpsUrlSchema,
  mediaUrls: mediaUrlsSchema,
  locale: z.enum(["es", "en"]).optional(),
  privacyConsent: z.boolean().refine(Boolean),
}

export const experienceDateSchema = pastOrTodayDateSchema

/** Reviews need 1-5 stars; incidents need an urgency level. */
export function refineExperiencePost(
  data: { category: PostCategory; rating: number; urgencyLevel?: UrgencyLevel | null },
  ctx: z.RefinementCtx,
) {
  if (data.category === CATEGORY_REQUIRES_RATING && data.rating < 1) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["rating"], message: "invalid_rating" })
  }
  if (data.category === CATEGORY_REQUIRES_URGENCY && !data.urgencyLevel) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["urgencyLevel"], message: "invalid_urgency" })
  }
}

/** Column values that depend on the category (stored and emailed the same way). */
export function experiencePostValues(data: {
  category: PostCategory
  rating: number
  urgencyLevel?: UrgencyLevel | null
  socialMediaUrl?: string | null
  mediaUrls?: string[] | null
}) {
  return {
    rating: data.category === CATEGORY_REQUIRES_RATING ? data.rating : 0,
    urgencyLevel:
      data.category === CATEGORY_REQUIRES_URGENCY ? data.urgencyLevel ?? null : null,
    socialMediaUrl: data.socialMediaUrl?.trim() || null,
    mediaUrls: data.mediaUrls?.length ? data.mediaUrls : null,
  }
}
