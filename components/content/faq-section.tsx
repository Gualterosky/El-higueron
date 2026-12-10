import { ArrowRight, Bot, CalendarX, ExternalLink, MessageCircle, Mountain, UserPlus, type LucideIcon } from "lucide-react"
import { getLocale, getTranslations } from "next-intl/server"
import { OpenChatButton } from "@/components/chat/open-chat-button"
import { getSiteSettings } from "@/lib/site-settings"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { whatsappUrl } from "@/lib/legal-info"
import { VENTANA_DE_LA_LUNA_URL } from "@/lib/recommendations"
import { formatCop } from "@/lib/reservas/pricing"
import { cn } from "@/lib/utils"

/** Questions in `Faq.items`. Only answered ones go there (system_architecture.md, section 26.10). */
const FAQ_KEYS = [
  "payment",
  "payOnArrival",
  "cancel",
  "climbingBooking",
  "tent",
  "parking",
  "pets",
  "beginners",
  "hikes",
  "weather",
  "rain",
  "stars",
] as const
type FaqKey = (typeof FAQ_KEYS)[number]

type Props = {
  /** Only these questions, in this order. Default: all of them. */
  only?: readonly FaqKey[]
  /** Link to the page with every question (when this one shows only some). */
  allHref?: "/visita"
  className?: string
}

/** Frequently asked questions: title on the left, questions that open on the right. */
export async function FaqSection({ only, allHref, className }: Props) {
  const [t, settings, locale] = await Promise.all([getTranslations("Faq"), getSiteSettings(), getLocale()])
  const hidden = settings.hiddenSections
  const keys = only ?? FAQ_KEYS
  // Values some answers use; prices come from the panel, never written in the texts.
  const priceLocale = locale === "en" ? "en" : "es"
  const values = {
    car: formatCop(settings.prices.parkingCar, priceLocale),
    motorcycle: formatCop(settings.prices.parkingMotorcycle, priceLocale),
  }
  // Extra buttons under some answers.
  const actions: Partial<
    Record<FaqKey, { key: string; href: string; label: string; external?: boolean; icon?: LucideIcon }[]>
  > = {
    cancel: [
      { key: "bookings", href: "/cuenta/reservas", label: t("items.cancel.bookings"), icon: CalendarX },
      { key: "register", href: "/registro", label: t("items.cancel.register"), icon: UserPlus },
    ],
    beginners: [
      ...(hidden.escalada
        ? []
        : [{ key: "guides", href: "/escalada#guias-profesionales", label: t("items.beginners.guides") }]),
      {
        key: "whatsapp",
        href: whatsappUrl(t("items.beginners.whatsappPrefill")),
        label: t("items.beginners.whatsapp"),
        external: true,
      },
    ],
    hikes: [
      {
        key: "ventanaDeLaLuna",
        href: VENTANA_DE_LA_LUNA_URL,
        label: t("items.hikes.link"),
        external: true,
        icon: ExternalLink,
      },
    ],
  }

  return (
    <section id={only ? undefined : "preguntas"} className={cn("scroll-mt-16 py-20 lg:py-28", className)}>
      <div className="container mx-auto grid gap-10 px-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16 lg:px-8">
        <div className="reveal">
          <h2 className="mb-4 text-balance text-3xl text-forest md:text-5xl">{t("title")}</h2>
          <p className="font-subtitle mb-8 max-w-md text-pretty text-lg text-muted-foreground">{t("subtitle")}</p>
          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
            <Button asChild size="lg" className="bg-forest text-white hover:bg-forest/90">
              <a href={whatsappUrl(t("whatsappPrefill"))} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-5" aria-hidden="true" />
                {t("whatsapp")}
              </a>
            </Button>
            {allHref ? (
              <Button asChild size="lg" variant="outline" className="border-forest text-forest hover:bg-forest hover:text-white">
                <Link href={`${allHref}#preguntas`}>
                  {t("seeAll")}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
          </div>

          {/* The chatbot already has the site's information: a quicker answer, without leaving */}
          <div className="mt-8 flex max-w-md items-start gap-4 rounded-2xl bg-beige p-5">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-forest text-white">
              <Bot className="size-6" />
            </span>
            <div>
              <p className="text-pretty text-sm text-foreground/85">{t("chatbotHint")}</p>
              <OpenChatButton className="mt-3 inline-flex items-center gap-2 rounded-full bg-orange px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-dark">
                {t("chatbot")}
                <ArrowRight className="size-4" aria-hidden="true" />
              </OpenChatButton>
            </div>
          </div>
        </div>

        <div className="reveal border-t border-forest/20">
          {keys.map((key, index) => (
            <details key={key} open={index === 0} className="group border-b border-forest/20">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-1 py-5 text-lg font-semibold text-foreground transition-colors hover:text-forest [&::-webkit-details-marker]:hidden">
                {t(`items.${key}.question`)}
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-forest/10 text-xl text-forest transition-transform group-open:rotate-45 motion-reduce:transition-none"
                >
                  +
                </span>
              </summary>
              <div className="max-w-2xl px-1 pb-6">
                <p className="text-pretty text-muted-foreground">{t(`items.${key}.answer`, values)}</p>
                {actions[key]?.length ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {actions[key].map((action) => {
                      const Icon = action.icon ?? (action.external ? MessageCircle : Mountain)
                      const className =
                        "inline-flex items-center gap-2 rounded-full border border-forest px-4 py-2 text-sm font-semibold text-forest transition-colors hover:bg-forest hover:text-white"
                      return action.external ? (
                        <a key={action.key} href={action.href} target="_blank" rel="noopener noreferrer" className={className}>
                          <Icon className="size-4" aria-hidden="true" />
                          {action.label}
                        </a>
                      ) : (
                        <Link key={action.key} href={action.href} className={className}>
                          <Icon className="size-4" aria-hidden="true" />
                          {action.label}
                        </Link>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
