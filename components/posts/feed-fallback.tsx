import type { ReactNode } from "react"
import { unstable_rethrow } from "next/navigation"
import { getTranslations } from "next-intl/server"

/**
 * Wraps a Server Component that reads publications. If the database fails, the
 * visitor sees a notice in its place and the rest of the page keeps working.
 */
export function withFeedFallback<P extends object>(
  scope: string,
  Feed: (props: P) => Promise<ReactNode>,
) {
  return async function FeedWithFallback(props: P) {
    try {
      return await Feed(props)
    } catch (error) {
      // redirect(), notFound() and dynamic rendering are not failures.
      unstable_rethrow(error)
      console.error(`[${scope}] the publications could not be loaded:`, error)
    }
    const t = await getTranslations("ErrorPage")
    return (
      <p
        role="status"
        className="mt-8 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground"
      >
        {t("feedUnavailable")}
      </p>
    )
  }
}
