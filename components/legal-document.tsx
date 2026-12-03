import type { Metadata } from "next"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { LEGAL_INFO } from "@/lib/legal-info"
import { MountainSilhouette } from "@/components/mountain-silhouette"

export type LegalDocumentKey = "privacy" | "terms" | "cookies" | "refunds"

type LegalSection = {
  heading: string
  paragraphs?: string[]
  items?: string[]
}

const LEGAL_ROUTES = [
  { key: "privacy", href: "/politica-de-privacidad" },
  { key: "terms", href: "/terminos-y-condiciones" },
  { key: "cookies", href: "/politica-de-cookies" },
  { key: "refunds", href: "/politica-de-reembolsos" },
] as const

export async function getLegalMetadata(locale: string, document: LegalDocumentKey): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: `LegalPages.${document}` })
  return { title: t("title"), description: t("description") }
}

export async function LegalDocument({ locale, document, children }: {
  locale: string
  document: LegalDocumentKey
  children?: React.ReactNode
}) {
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: `LegalPages.${document}` })
  const common = await getTranslations({ locale, namespace: "LegalPages.common" })
  const sections = t.raw("sections") as LegalSection[]
  const sources = t.raw("sources") as Array<{ label: string; url: string }>

  return (
    <div className="min-h-screen bg-beige">
      <header className="relative overflow-hidden bg-forest px-4 py-16 text-white sm:py-20">
        <div className="pointer-events-none absolute -right-20 -top-40 h-80 w-80 rounded-full border border-white/15" />
        <div className="pointer-events-none absolute -right-10 -top-28 h-80 w-80 rounded-full border border-white/10" />
        <div className="container relative mx-auto max-w-4xl">
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">{t("title")}</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/80">{t("description")}</p>
          <p className="mt-5 text-xs text-white/60">{t.has("updated") ? t("updated") : common("updated")}</p>
        </div>
      </header>

      <div className="container mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-16">
        <nav aria-label={common("pageNavigation")} className="h-fit rounded-xl border border-forest/10 bg-white p-5 lg:sticky lg:top-24">
          <p className="mb-3 text-xs font-bold uppercase tracking-widest text-forest">{common("navigation")}</p>
          <ul className="space-y-2">
            {LEGAL_ROUTES.map((route) => (
              <li key={route.key}>
                <Link
                  href={route.href}
                  aria-current={document === route.key ? "page" : undefined}
                  className={`block rounded-md px-2 py-1.5 text-sm transition-colors ${document === route.key ? "bg-forest/10 font-semibold text-forest" : "text-muted-foreground hover:bg-beige hover:text-forest"}`}
                >
                  {common(`links.${route.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-7">
          {sections.map((section, index) => (
            <section key={section.heading} className="rounded-xl border border-forest/10 bg-white px-5 py-6 shadow-sm sm:px-8 sm:py-8">
              <div className="mb-4 flex items-center gap-3">
                <span className="text-xs font-semibold tracking-widest text-orange-dark">{String(index + 1).padStart(2, "0")}</span>
                <h2 className="text-xl font-bold text-forest sm:text-2xl">{section.heading}</h2>
              </div>
              <div className="space-y-3 text-sm leading-7 text-foreground/80 sm:text-base">
                {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                {section.items && (
                  <ul className="list-disc space-y-2 pl-5">
                    {section.items.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                )}
              </div>
            </section>
          ))}

          {children}

          <section className="rounded-xl border border-forest/10 bg-white px-5 py-6 sm:px-8">
            <h2 className="text-lg font-bold text-forest">{common("sources")}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
              {sources.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-forest underline underline-offset-2">
                    {source.label}
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-forest/20 bg-forest px-5 py-7 text-sm text-white sm:px-8">
            <h2 className="text-xl font-bold">{common("contactTitle")}</h2>
            <p className="mt-2 font-medium">{LEGAL_INFO.razonSocial} · NIT {LEGAL_INFO.nit} · RNT {LEGAL_INFO.rnt}</p>
            <p className="mt-1 text-white/80">{LEGAL_INFO.address}</p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
              <a className="underline underline-offset-4" href={`mailto:${LEGAL_INFO.email}`}>{LEGAL_INFO.email}</a>
              <a className="underline underline-offset-4" href={`tel:${LEGAL_INFO.phone.replace(/\s/g, "")}`}>{LEGAL_INFO.phone}</a>
            </div>
          </section>
        </div>
      </div>

      <MountainSilhouette variant="footer" />
    </div>
  )
}
