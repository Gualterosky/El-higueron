import type { MetadataRoute } from "next"
import { getSiteUrl } from "@/lib/email/resend"
import { buildSitemap } from "@/lib/seo/public-pages"
import { getSiteSettings } from "@/lib/site-settings"

// Read the panel switches on each request: hiding a page removes it from the sitemap at once.
export const dynamic = "force-dynamic"

/** /sitemap.xml: public pages not hidden from the panel (system_architecture.md, section 28). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { hiddenSections, maintenanceMode } = await getSiteSettings()
  return buildSitemap(getSiteUrl(), hiddenSections, maintenanceMode)
}
