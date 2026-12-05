import { CalendarCheck, Compass, Mail, MapPin, MessageCircle, Mountain, Receipt } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { LEGAL_INFO, whatsappUrl } from "@/lib/legal-info"
import { getHiddenSections } from "@/lib/site-settings"
import { SitePhoto } from "@/components/media/site-photo"
import { LinkList, type LinkListItem } from "@/components/link-list"
import { MAPS_URL, SiteMap } from "@/components/content/site-map"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function ContactoPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const [t, hidden] = await Promise.all([
    getTranslations("Contacto"),
    getHiddenSections(),
  ])

  const channels: LinkListItem[] = [
    {
      key: "whatsapp",
      label: t("whatsapp.title"),
      description: t("whatsapp.body"),
      icon: MessageCircle,
      href: whatsappUrl(t("whatsapp.prefill")),
      external: true,
    },
    {
      key: "email",
      label: t("email.title"),
      description: <span className="break-all">{LEGAL_INFO.email}</span>,
      icon: Mail,
      href: `mailto:${LEGAL_INFO.email}`,
      external: true,
    },
    {
      key: "location",
      label: t("location.title"),
      // Same place, old and new road format: some people know only one of them.
      description: (
        <span className="block">
          {t("location.line1")}
          <span className="block">{t("location.line2")}</span>
          <span className="block">{t("location.line3")}</span>
          <span className="mt-1 block text-xs">{t("location.addressNote")}</span>
        </span>
      ),
      icon: MapPin,
      href: MAPS_URL,
      external: true,
    },
  ]

  // Other pages, each in its own place: contact is not where reservations or guides are made.
  const allPages: (LinkListItem & { section: "escalada" | "reservas" | "tarifas" | "visita" })[] = [
    {
      key: "guides",
      section: "escalada",
      label: t("more.guides.label"),
      description: t("more.guides.description"),
      icon: Mountain,
      href: "/escalada#guias-profesionales",
    },
    {
      key: "reservas",
      section: "reservas",
      label: t("more.reservas.label"),
      description: t("more.reservas.description"),
      icon: CalendarCheck,
      href: "/reservas",
    },
    {
      key: "tarifas",
      section: "tarifas",
      label: t("more.tarifas.label"),
      description: t("more.tarifas.description"),
      icon: Receipt,
      href: "/tarifas",
    },
    {
      key: "visita",
      section: "visita",
      label: t("more.visita.label"),
      description: t("more.visita.description"),
      icon: Compass,
      href: "/visita",
    },
  ]
  const pages = allPages.filter(({ section }) => !hidden[section])

  const legal = [
    ["razonSocial", LEGAL_INFO.razonSocial],
    ["nombreComercial", LEGAL_INFO.nombreComercial],
    ["nit", LEGAL_INFO.nit],
  ] as const

  return (
    <div className="flex flex-col">
      {/* Big title and the ways to reach us (system_architecture.md, section 26.9) */}
      <section className="bg-background pb-20 pt-20 lg:pb-28 lg:pt-28">
        <div className="container mx-auto max-w-5xl px-4 lg:px-8">
          <h1 className="animate-fade-in-up text-balance text-6xl text-forest md:text-8xl">
            {t("hero.title")}
          </h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mt-6 max-w-2xl text-pretty text-lg text-muted-foreground md:text-xl">
            {t("hero.subtitle")}
          </p>

          <div className="reveal mt-14 lg:mt-20">
            <h2 className="mb-2 text-3xl text-forest md:text-4xl">{t("findUs.title")}</h2>
            <p className="mb-8 text-muted-foreground">{t("findUs.subtitle")}</p>
            <LinkList items={channels} />
          </div>

          <div className="reveal mt-16 lg:mt-20">
            <h2 className="mb-2 text-3xl text-forest md:text-4xl">{t("map.title")}</h2>
            <p className="mb-8 text-muted-foreground">{t("map.subtitle")}</p>
            <SiteMap title={t("map.iframeTitle")} height={440} />
          </div>

          {pages.length > 0 ? (
            <div className="reveal mt-16 lg:mt-20">
              <h2 className="mb-2 text-3xl text-forest md:text-4xl">{t("more.title")}</h2>
              <p className="mb-8 text-muted-foreground">{t("more.subtitle")}</p>
              <LinkList items={pages} />
            </div>
          ) : null}
        </div>
      </section>

      {/* Legal information, same style: a line between rows */}
      <section className="bg-beige py-20 lg:py-24">
        <div className="container mx-auto max-w-5xl px-4 lg:px-8">
          <div className="reveal">
            <h2 className="mb-3 text-3xl text-forest md:text-4xl">{t("legal.title")}</h2>
            <p className="mb-10 max-w-xl text-muted-foreground">{t("legal.subtitle")}</p>
            <dl className="grid border-t border-forest/20 sm:grid-cols-2 sm:gap-x-10">
              {legal.map(([key, value]) => (
                <div key={key} className="border-b border-forest/20 py-5">
                  <dt className="text-sm text-muted-foreground">{t(`legal.${key}`)}</dt>
                  <dd className="font-title mt-1 text-2xl text-forest">{value}</dd>
                </div>
              ))}
              <div className="border-b border-forest/20 py-5">
                <dt className="text-sm text-muted-foreground">{t("legal.rnt")}</dt>
                <dd className="font-title mt-1 text-2xl text-forest">
                  {LEGAL_INFO.rnt}
                  <a
                    href={LEGAL_INFO.rntVerificationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block font-sans text-sm text-forest underline underline-offset-2 transition-colors hover:text-forest/80"
                  >
                    {t("legal.rntVerify")}
                  </a>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Photo to close */}
      <section className="relative h-[40vh] overflow-clip">
        <SitePhoto name="mountainSunny" sizes="100vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest/70 to-transparent" />
        <div className="absolute inset-x-0 bottom-8 text-center">
          <p className="font-title text-3xl text-white text-shadow-lg md:text-4xl">{t("banner.text")}</p>
        </div>
      </section>
    </div>
  )
}
