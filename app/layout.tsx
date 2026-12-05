import type { Metadata, Viewport } from "next"
import { getSiteUrl } from "@/lib/email/resend"
import { getSiteSettings } from "@/lib/site-settings"
import { SEASON_LOGOS } from "@/lib/site-settings/season-logo"
import "./globals.css"

export const viewport: Viewport = {
  themeColor: "#2d5a3d",
  width: "device-width",
  initialScale: 1,
}

const baseMetadata: Metadata = {
  authors: [{ name: "Camping El Higuerón" }],
  keywords: [
    "camping",
    "escalada",
    "boulder",
    "colombia",
    "montaña",
    "naturaleza",
    "bendito sea",
    "el higuerón",
  ],
}

/** The tab icon follows the season chosen in the admin panel. */
export async function generateMetadata(): Promise<Metadata> {
  const { season } = await getSiteSettings()
  return {
    ...baseMetadata,
    // Shared links need full addresses for their picture (app/[locale]/opengraph-image.tsx).
    metadataBase: new URL(getSiteUrl()),
    twitter: { card: "summary_large_image" },
    icons: { icon: { url: SEASON_LOGOS[season].icon, type: "image/svg+xml", sizes: "any" } },
  }
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return children
}
