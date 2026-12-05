import type { MetadataRoute } from "next"
import { getSiteUrl } from "@/lib/email/resend"
import { buildRobots } from "@/lib/seo/public-pages"

/** /robots.txt: what Google may visit (system_architecture.md, section 28). */
export default function robots(): MetadataRoute.Robots {
  return buildRobots(getSiteUrl())
}
