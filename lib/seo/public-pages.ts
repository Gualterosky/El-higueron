import type { MetadataRoute } from "next"
import { routing } from "@/i18n/routing"
import { BOULDERS } from "@/lib/boulder/boulders"
import { MURO_ROUTES, getMuroRoutePath } from "@/lib/muro/routes"
import type { ContentSection, HiddenSections } from "@/lib/site-settings/types"

/**
 * Public pages for Google (system_architecture.md, section 28). Each page that anyone can open
 * goes here, with the panel switch that hides it. A new public page MUST be added here or to
 * `NOT_IN_SITEMAP`: `lib/seo/public-pages.test.ts` fails otherwise.
 */
export type PublicPage = {
  /** Path without the language, as in `app/[locale]/…`. "/" is the home page. */
  path: string
  /** Panel switch that hides it (Panel > Contenido > Secciones). Without it, always visible. */
  section?: ContentSection
  /** Still reachable while the site is in maintenance (`MAINTENANCE_ALLOWED` in layout-shell). */
  duringMaintenance?: boolean
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>
  priority: number
}

export const PUBLIC_PAGES: PublicPage[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/el-lugar", section: "elLugar", changeFrequency: "monthly", priority: 0.8 },
  { path: "/escalada", section: "escalada", changeFrequency: "monthly", priority: 0.9 },
  { path: "/muro", section: "muro", changeFrequency: "weekly", priority: 0.8 },
  // Only the -H address. The one without it (/muro/MBS01) is for the QR codes at the wall,
  // shows the same page with a theCrag / El Higuerón choice and names the -H one as canonical.
  ...MURO_ROUTES.map((route) => ({
    path: getMuroRoutePath(route.id),
    section: "muro" as const,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  })),
  { path: "/boulder", section: "boulder", changeFrequency: "weekly", priority: 0.8 },
  ...BOULDERS.map((boulder) => ({
    path: `/boulder/${boulder.id}`,
    section: "boulder" as const,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  })),
  { path: "/camping", section: "camping", changeFrequency: "monthly", priority: 0.9 },
  { path: "/equipos", section: "equipos", changeFrequency: "weekly", priority: 0.7 },
  { path: "/visita", section: "visita", changeFrequency: "monthly", priority: 0.8 },
  { path: "/reservas", section: "reservas", changeFrequency: "monthly", priority: 0.9 },
  { path: "/tarifas", section: "tarifas", changeFrequency: "monthly", priority: 0.8 },
  { path: "/galeria", section: "galeria", changeFrequency: "weekly", priority: 0.6 },
  { path: "/comunidad", section: "comunidad", changeFrequency: "weekly", priority: 0.5 },
  { path: "/nuestro-logo", section: "logo", changeFrequency: "monthly", priority: 0.4 },
  { path: "/historia", section: "historia", changeFrequency: "monthly", priority: 0.5 },
  { path: "/talleres", section: "talleres", changeFrequency: "monthly", priority: 0.6 },
  { path: "/evento", section: "evento", changeFrequency: "weekly", priority: 0.6 },
  { path: "/contacto", changeFrequency: "yearly", priority: 0.6 },
  { path: "/terminos-y-condiciones", duringMaintenance: true, changeFrequency: "yearly", priority: 0.2 },
  { path: "/politica-de-privacidad", duringMaintenance: true, changeFrequency: "yearly", priority: 0.2 },
  { path: "/politica-de-cookies", duringMaintenance: true, changeFrequency: "yearly", priority: 0.2 },
  { path: "/politica-de-reembolsos", duringMaintenance: true, changeFrequency: "yearly", priority: 0.2 },
]

/**
 * Pages under `app/[locale]` that are left out on purpose, and why. Paths use `*` for any
 * subpage (`/admin/*`).
 */
export const NOT_IN_SITEMAP: Record<string, string> = {
  "/admin/*": "Panel: needs an account",
  "/staff/*": "Panel: needs an account",
  "/cuenta/*": "Panel: needs an account",
  "/cambiar-contrasena": "Needs an account; the page says noindex",
  "/segundo-paso": "Needs an administrator account; the page says noindex",
  "/login": "Sign-in form; the page says noindex",
  "/registro": "Sign-up form; the page says noindex",
  "/recuperar-contrasena": "Account form; the page says noindex",
  "/form": "Survey shared by link, not linked from the site",
  "/[...rest]": "Not-found page for unknown addresses",
}

/** Paths of the panels and the API: never for Google (robots.txt). */
export const PRIVATE_PATHS = ["/admin", "/staff", "/cuenta", "/cambiar-contrasena", "/segundo-paso"] as const

/** Pages Google may see now: the ones not hidden from the panel, and in maintenance only the legal ones. */
export function visiblePublicPages(hidden: HiddenSections, maintenanceMode: boolean): PublicPage[] {
  return PUBLIC_PAGES.filter((page) => {
    if (maintenanceMode && !page.duringMaintenance) return false
    return !page.section || !hidden[page.section]
  })
}

function localizedUrl(siteUrl: string, locale: string, path: string): string {
  return `${siteUrl}/${locale}${path === "/" ? "" : path}`
}

/** One entry per page and language, each one pointing to its other language (hreflang). */
export function buildSitemap(
  siteUrl: string,
  hidden: HiddenSections,
  maintenanceMode: boolean,
): MetadataRoute.Sitemap {
  return visiblePublicPages(hidden, maintenanceMode).flatMap((page) => {
    const languages: Record<string, string> = Object.fromEntries(
      routing.locales.map((locale) => [locale, localizedUrl(siteUrl, locale, page.path)]),
    )
    languages["x-default"] = localizedUrl(siteUrl, routing.defaultLocale, page.path)
    return routing.locales.map((locale) => ({
      url: localizedUrl(siteUrl, locale, page.path),
      changeFrequency: page.changeFrequency,
      priority: page.priority,
      alternates: { languages },
    }))
  })
}

/** robots.txt: everything public is allowed; panels, account pages and the API are not. */
export function buildRobots(siteUrl: string): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        ...routing.locales.flatMap((locale) => PRIVATE_PATHS.map((path) => `/${locale}${path}`)),
      ],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
