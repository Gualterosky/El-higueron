"use client"

import Image from "next/image"
import { Mail, Phone } from "lucide-react"
import { useTranslations } from "next-intl"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { SiteLogo } from "@/components/site-logo"
import { Link } from "@/i18n/navigation"
import { LEGAL_INFO, whatsappUrl } from "@/lib/legal-info"
import { photoUrl } from "@/lib/media/photos"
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
    { href: "/tarifas" as const, key: "tarifas" as const, label: t("links.tarifas") },
    { href: "/nuestro-logo" as const, key: "logo" as const, label: t("links.logo") },
    { href: "/galeria" as const, key: "galeria" as const, label: t("links.galeria") },
    { href: "/contacto" as const, key: "contacto" as const, label: t("links.contacto") },
  ].filter((link) => !(isHideableSection(link.key) && hiddenSections?.[link.key]))

  return (
    <footer className="border-t border-border bg-forest text-primary-foreground">
      <div className="container mx-auto px-4 pb-4 pt-12 lg:px-8">
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <Link href="/" className="mb-4 flex items-center gap-2">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white">
                <SiteLogo alt="" className="h-9 w-auto" />
              </span>
              <span className="font-brand text-2xl">{t("brand")}</span>
            </Link>
            <p className="text-sm leading-relaxed text-primary-foreground/80">
              {t("tagline")}
            </p>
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
                  href={whatsappUrl()}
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
      </div>

      {/* The name, huge, behind the mountain (system_architecture.md, section 26.9). Decorative:
          the name is already written next to the logo. */}
      <div aria-hidden="true" className="relative isolate flex items-end overflow-clip pt-20 lg:pt-28">
        <Image src={photoUrl("mountainAfternoon")} alt="" fill sizes="100vw" className="object-cover object-[center_35%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-forest via-forest/25 via-40% to-black/20" />
        <p className="font-brand relative w-full whitespace-nowrap pb-[calc(var(--silhouette-height)*0.45)] text-center text-[clamp(3.5rem,15vw,14rem)] leading-none text-white text-shadow-lg">
          {t("brand")}
        </p>
        <MountainSilhouette variant="hero" className="text-forest" />
      </div>

      <div className="container mx-auto px-4 pb-12 lg:px-8">
        <div className="pt-6 text-center">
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
          <p className="text-sm font-medium text-primary-foreground/90">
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
