import type { Metadata } from "next"
import { NextIntlClientProvider, hasLocale } from "next-intl"
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server"
import { notFound } from "next/navigation"
import { Analytics } from "@vercel/analytics/next"
import { SeasonProvider } from "@/components/site-logo"
import { LocalePreferenceSync } from "@/components/locale-preference-sync"
import { LayoutShell } from "@/components/layout-shell"
import { publicClientMessages } from "@/i18n/client-messages"
import { routing } from "@/i18n/routing"
import { getSiteSettings } from "@/lib/site-settings"
import { getLiveAnnouncement } from "@/lib/announcement/queries"
import { siteFontVariables } from "@/lib/fonts/site"

type Props = {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Meta" })

  return {
    title: t("title"),
    description: t("description"),
    openGraph: {
      title: t("ogTitle"),
      description: t("ogDescription"),
      type: "website",
      locale: locale === "en" ? "en_US" : "es_CO",
    },
  }
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params
  if (!hasLocale(routing.locales, locale)) {
    notFound()
  }

  setRequestLocale(locale)
  const [messages, settings, announcement] = await Promise.all([
    getMessages(),
    getSiteSettings(),
    getLiveAnnouncement(locale),
  ])

  // Preconecta con los orígenes de imágenes externos (R2 para el sitio,
  // Cloudinary para las publicaciones) para adelantar el handshake TLS antes
  // de que el navegador pida la primera imagen.
  const r2Origin = process.env.R2_PUBLIC_URL
    ? new URL(process.env.R2_PUBLIC_URL).origin
    : null

  return (
    <html lang={locale} className={siteFontVariables} data-scroll-behavior="smooth">
      {/* Browser extensions add classes to <body> before React loads (e.g. "kapture-loaded").
          This only ignores the attributes of <body> itself, not its children. */}
      <body className="min-h-screen font-sans antialiased" suppressHydrationWarning>
        {r2Origin ? <link rel="preconnect" href={r2Origin} crossOrigin="anonymous" /> : null}
        <NextIntlClientProvider messages={publicClientMessages(messages)}>
          <LocalePreferenceSync />
          <SeasonProvider season={settings.season}>
            <div className="flex min-h-screen flex-col">
              <LayoutShell
                maintenanceMode={settings.maintenanceMode}
                hiddenSections={settings.hiddenSections}
                announcement={announcement}
              >
                {children}
              </LayoutShell>
            </div>
          </SeasonProvider>
        </NextIntlClientProvider>
        <Analytics />
      </body>
    </html>
  )
}
