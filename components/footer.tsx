"use client"

import { Instagram, Facebook, Mail, Phone } from "lucide-react"
import { useTranslations } from "next-intl"
import { SiteLogo } from "@/components/site-logo"
import { Link } from "@/i18n/navigation"
import { LEGAL_INFO } from "@/lib/legal-info"
import {
  CONTENT_SECTIONS,
  type ContentSection,
  type HiddenSections,
} from "@/lib/site-settings/types"

function isHideableSection(key: string): key is ContentSection {
  return (CONTENT_SECTIONS as readonly string[]).includes(key)
}

export function Footer({
  hiddenSections,
}: {
  hiddenSections?: HiddenSections
}) {
  const t = useTranslations("Footer")
  const tCommon = useTranslations("Common")

  const quickLinks = [
    { href: "/" as const, key: "inicio" as const, label: t("links.inicio") },
    { href: "/el-lugar" as const, key: "elLugar" as const, label: t("links.elLugar") },
    { href: "/escalada" as const, key: "escalada" as const, label: t("links.escalada") },
    { href: "/muro" as const, key: "muro" as const, label: t("links.muro") },
    { href: "/boulder" as const, key: "boulder" as const, label: t("links.boulder") },
    { href: "/camping" as const, key: "camping" as const, label: t("links.camping") },
  ].filter((link) => !(isHideableSection(link.key) && hiddenSections?.[link.key]))

  const moreLinks = [
    { href: "/equipos" as const, key: "equipos" as const, label: t("links.equipos") },
    { href: "/visita" as const, key: "visita" as const, label: t("links.visita") },
    { href: "/reservas" as const, key: "reservas" as const, label: t("links.reservas") },
    { href: "/galeria" as const, key: "galeria" as const, label: t("links.galeria") },
    { href: "/contacto" as const, key: "contacto" as const, label: t("links.contacto") },
  ].filter((link) => !(isHideableSection(link.key) && hiddenSections?.[link.key]))

  return (
    <footer className="border-t border-border bg-forest text-primary-foreground">
      <div className="container mx-auto px-4 py-12 lg:px-8">
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <Link href="/" className="mb-4 flex items-center gap-2">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white">
                <SiteLogo alt="" className="h-9 w-auto" />
              </span>
              <span className="font-brand text-2xl">{t("brand")}</span>
            </Link>
            <p className="mb-6 text-sm leading-relaxed text-primary-foreground/80">
              {t("tagline")}
            </p>
            <div className="flex gap-4">
              <a
                href="#"
                className="rounded-full bg-primary-foreground/10 p-2 transition-colors hover:bg-primary-foreground/20"
                aria-label={tCommon("instagram")}
              >
                <Instagram className="h-5 w-5" />
              </a>
              <a
                href="#"
                className="rounded-full bg-primary-foreground/10 p-2 transition-colors hover:bg-primary-foreground/20"
                aria-label={tCommon("facebook")}
              >
                <Facebook className="h-5 w-5" />
              </a>
            </div>
          </div>

          <div>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider">
              {t("sections.quickLinks")}
            </h2>
            <ul className="flex flex-col gap-2">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-primary-foreground/80 transition-colors hover:text-primary-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider">
              {t("sections.moreInfo")}
            </h2>
            <ul className="flex flex-col gap-2">
              {moreLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-primary-foreground/80 transition-colors hover:text-primary-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider">
              {t("sections.contact")}
            </h2>
            <ul className="flex flex-col gap-3">
              <li>
                <a
                  href={`https://wa.me/${LEGAL_INFO.phone.replace(/\D/g, "")}`}
                  className="flex items-center gap-2 text-sm text-primary-foreground/80 transition-colors hover:text-primary-foreground"
                >
                  <Phone className="h-4 w-4" />
                  <span>{t("whatsapp")}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${LEGAL_INFO.email}`}
                  className="flex items-center gap-2 text-sm text-primary-foreground/80 transition-colors hover:text-primary-foreground"
                >
                  <Mail className="h-4 w-4" />
                  <span>{LEGAL_INFO.email}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-primary-foreground/20 pt-8 text-center">
          <nav aria-label={t("legal.navigation")} className="mb-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
            {([
              ["/politica-de-privacidad", "privacy"],
              ["/terminos-y-condiciones", "terms"],
              ["/politica-de-cookies", "cookies"],
              ["/politica-de-reembolsos", "refunds"],
            ] as const).map(([href, key]) => (
              <Link key={href} href={href} className="text-primary-foreground/80 underline-offset-4 hover:text-white hover:underline">
                {t(`legal.${key}`)}
              </Link>
            ))}
          </nav>
          <p className="text-sm text-primary-foreground/80">
            {t("copyright", { year: new Date().getFullYear() })}
          </p>
          <p className="mt-3 text-sm font-medium text-primary-foreground/90">
            {t("legal.line", {
              razonSocial: LEGAL_INFO.razonSocial,
              nit: LEGAL_INFO.nit,
              rnt: LEGAL_INFO.rnt,
            })}
          </p>
        </div>
      </div>
    </footer>
  )
}
