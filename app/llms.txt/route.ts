import { getSiteUrl } from "@/lib/email/resend"
import { buildLlmsTxt } from "@/lib/seo/llms-txt"
import { getSiteSettings } from "@/lib/site-settings"

// Prices, hours and hidden pages are read on each request, like /sitemap.xml.
export const dynamic = "force-dynamic"

/** /llms.txt: a short guide to the site for AI assistants (system_architecture.md, section 32.5). */
export async function GET() {
  const { prices, openingHours, hiddenSections, maintenanceMode } = await getSiteSettings()
  const body = buildLlmsTxt({
    siteUrl: getSiteUrl(),
    prices,
    openingHours,
    hidden: hiddenSections,
    maintenanceMode,
  })
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600",
    },
  })
}
