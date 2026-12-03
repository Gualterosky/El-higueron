"use client"

import { Construction, Mail, MapPin, MessageCircle, Phone } from "lucide-react"
import { useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { LEGAL_INFO } from "@/lib/legal-info"

export function MaintenanceScreen() {
  const t = useTranslations("Maintenance")
  const phoneHref = `tel:${LEGAL_INFO.phone.replace(/[^\d+]/g, "")}`
  const whatsappHref = `https://wa.me/${LEGAL_INFO.phone.replace(/\D/g, "")}`

  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-stone-800 px-4 py-10 text-beige">
      <div className="flex w-full max-w-lg flex-col items-center gap-4 text-center">
        <Construction className="h-12 w-12 text-orange-light" aria-hidden />
        <p className="font-brand text-xl text-beige">
          El Higuerón
        </p>
        <h1 className="font-title text-3xl sm:text-4xl">
          {t("title")}
        </h1>
        <p className="text-sm leading-relaxed text-beige/80 sm:text-base">
          {t("body")}
        </p>

        <section
          aria-label={t("contactPrompt")}
          className="mt-2 w-full rounded-xl border border-beige/15 bg-stone-900/50 p-5 text-left sm:p-6"
        >
          <p className="text-center text-xs font-medium text-beige/85 sm:text-sm">
            {t("contactPrompt")}
          </p>

          <ul className="mt-4 flex flex-col gap-2.5 text-sm text-beige/90">
            <li>
              <a
                href={phoneHref}
                className="flex items-center gap-2.5 transition-colors hover:text-orange-light"
              >
                <Phone className="h-4 w-4 shrink-0 text-orange-light" aria-hidden />
                <span>
                  <span className="text-beige/65">{t("phoneLabel")}: </span>
                  {LEGAL_INFO.phone}
                </span>
              </a>
            </li>
            <li>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 transition-colors hover:text-orange-light"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-orange-light" aria-hidden />
                <span>
                  <span className="text-beige/65">{t("whatsappLabel")}: </span>
                  {LEGAL_INFO.phone}
                </span>
              </a>
            </li>
            <li>
              <a
                href={`mailto:${LEGAL_INFO.email}`}
                className="flex items-center gap-2.5 break-all transition-colors hover:text-orange-light"
              >
                <Mail className="h-4 w-4 shrink-0 text-orange-light" aria-hidden />
                <span>
                  <span className="text-beige/65">{t("emailLabel")}: </span>
                  {LEGAL_INFO.email}
                </span>
              </a>
            </li>
            <li className="flex items-start gap-2.5 text-xs leading-relaxed text-beige/75">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-light" aria-hidden />
              <span>{LEGAL_INFO.address}</span>
            </li>
          </ul>

          <div className="mt-4 border-t border-beige/10 pt-3 text-center text-xs text-beige/60">
            <p className="font-medium text-beige/75">{LEGAL_INFO.nombreComercial}</p>
            <p className="mt-0.5">
              {t("legalLine", {
                razonSocial: LEGAL_INFO.razonSocial,
                nit: LEGAL_INFO.nit,
                rnt: LEGAL_INFO.rnt,
              })}
            </p>
          </div>
        </section>

        <Link
          href="/login"
          className="mt-2 text-sm font-medium text-orange-light underline-offset-4 hover:underline"
        >
          {t("loginLink")}
        </Link>
      </div>
    </main>
  )
}
