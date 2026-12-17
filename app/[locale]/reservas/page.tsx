import type { Metadata } from "next"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Backpack, Compass, MessageCircle, Mountain, Receipt } from "lucide-react"
import { assertSectionVisible, getSiteSettings } from "@/lib/site-settings"
import { formatTime } from "@/lib/site-settings/types"
import { getCampingTentInfo } from "@/lib/equipos/item-queries"
import { getReservableCombos } from "@/lib/equipos/combo-queries"
import { comboPartLabel } from "@/lib/equipos/combos"
import { categoryName } from "@/lib/equipos/categories"
import { getEquipmentCategories } from "@/lib/equipos/category-queries"
import { MAX_PEOPLE, formatCop } from "@/lib/reservas/pricing"
import { getBookingRules } from "@/lib/reservas/rules"
import { db } from "@/lib/db"
import { ReservationForm } from "@/components/reservation-form"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { LinkList, type LinkListItem } from "@/components/link-list"
import { cn } from "@/lib/utils"

const STEP_KEYS = ["choose", "send", "wait", "arrive"] as const

// Tent price/availability come from the DB and change from the admin panel.
export const dynamic = "force-dynamic"

type Props = {
  params: Promise<{ locale: string }>
}

/** Combos for the form; a failure only hides them (the booking still works without). */
async function loadCombos() {
  try {
    return await getReservableCombos()
  } catch (error) {
    console.error("[reservas] combos could not be loaded:", error)
    return []
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Reservas" })
  return {
    title: t("meta.title"),
    description: t("meta.description"),
  }
}

export default async function ReservasPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("reservas", locale)
  const [t, categories, tent, settings, rules, reservableCombos] = await Promise.all([
    getTranslations("Reservas"),
    getEquipmentCategories(),
    getCampingTentInfo(),
    getSiteSettings(),
    getBookingRules({ db }),
    loadCombos(),
  ])
  // Only combos switched on for bookings in the panel reach this list (section 6.b.3).
  const combos = reservableCombos.map((combo) => ({
    id: combo.id,
    name: combo.name,
    price: combo.price,
    listPrice: combo.listPrice,
    maxUnits: combo.maxUnits,
    tentsPerUnit: combo.tentsPerUnit,
    imageUrl: combo.imageUrl,
    partImages: combo.partImages,
    details: combo.details,
    contents: combo.parts
      .map((part) => {
        const label = categoryName(categories, part.category, locale)
        return `${part.quantity} × ${comboPartLabel(label, part.category, part.modelName)}`
      })
      .join(" + "),
  }))
  const hidden = settings.hiddenSections
  const priceLocale = locale === "en" ? "en" : "es"
  // The form's limit is the capacity set in the panel (section 32.4); more people go by WhatsApp.
  const maxPeople = Math.min(settings.campingCapacityPerNight ?? MAX_PEOPLE, MAX_PEOPLE)

  // Park hours from the panel (Contenido > Horario del parque).
  const { weekdays, weekends } = settings.openingHours
  const range = (day: { open: string; close: string }) =>
    `${formatTime(day.open, locale)} – ${formatTime(day.close, locale)}`

  const facts: { key: string; label: string; value: string; note?: string }[] = [
    {
      key: "camping",
      label: t("facts.camping.label"),
      value: t("facts.camping.value", { price: formatCop(settings.prices.camping, priceLocale) }),
      note: t("facts.camping.note"),
    },
    ...(tent
      ? [{
          key: "tent",
          label: t("facts.tent.label"),
          value: tent.pricePerNight != null
            ? t("facts.tent.value", { price: formatCop(tent.pricePerNight, priceLocale) })
            : t("facts.tent.tbc"),
        }]
      : []),
    { key: "arrival", label: t("facts.arrival.label"), value: t("facts.arrival.value"), note: t("facts.arrival.note") },
    {
      key: "hours",
      label: t("facts.hours.label"),
      value: t("facts.hours.weekdays", { hours: range(weekdays) }),
      note: t("facts.hours.weekends", { hours: range(weekends) }),
    },
  ]

  // Everything that does not need a reservation lives on its own page.
  const allLinks: (LinkListItem & { section?: "escalada" | "equipos" | "visita" | "tarifas" })[] = [
    { key: "escalada", section: "escalada", label: t("links.escalada.label"), description: t("links.escalada.description"), icon: Mountain, href: "/escalada" },
    { key: "equipos", section: "equipos", label: t("links.equipos.label"), description: t("links.equipos.description"), icon: Backpack, href: "/equipos" },
    { key: "visita", section: "visita", label: t("links.visita.label"), description: t("links.visita.description"), icon: Compass, href: "/visita" },
    { key: "tarifas", section: "tarifas", label: t("links.tarifas.label"), description: t("links.tarifas.description"), icon: Receipt, href: "/tarifas" },
    { key: "contacto", label: t("links.contacto.label"), description: t("links.contacto.description"), icon: MessageCircle, href: "/contacto" },
  ]
  const links = allLinks.filter(({ section }) => !(section && hidden[section]))

  return (
    <div className="flex flex-col">
      {/* Big title and the four steps: sending the request is not the confirmation (section 26.10) */}
      <section className="bg-beige pb-14 pt-20 lg:pb-20 lg:pt-28">
        <div className="container mx-auto max-w-6xl px-4 lg:px-8">
          <h1 className="animate-fade-in-up text-balance text-5xl text-forest md:text-7xl">
            {t("hero.title")}
          </h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mt-6 max-w-2xl text-pretty text-lg text-muted-foreground">
            {t("hero.subtitle")}
          </p>

          <h2 className="mt-14 text-3xl text-forest md:text-4xl">{t("steps.title")}</h2>
          <ol className="mt-8 grid gap-0 md:grid-cols-4 md:gap-7">
            {STEP_KEYS.map((key, index) => (
              <li
                key={key}
                className={cn(
                  "relative min-h-24 pb-8 pl-[4.5rem] md:pb-0 md:pl-0 md:pt-[4.5rem]",
                  // Dashed line to the next step: down on phones, across on computers.
                  index < STEP_KEYS.length - 1 &&
                    "after:absolute after:bottom-1 after:left-[1.6rem] after:top-[3.75rem] after:border-l-2 after:border-dashed after:border-forest/40 md:after:bottom-auto md:after:left-[4.25rem] md:after:right-[-1rem] md:after:top-[1.6rem] md:after:border-l-0 md:after:border-t-2",
                )}
              >
                <span
                  aria-hidden="true"
                  className="font-title absolute left-0 top-0 flex size-[3.25rem] items-center justify-center rounded-full bg-forest text-2xl text-white"
                >
                  {index + 1}
                </span>
                <h3 className="font-title text-2xl text-forest">{t(`steps.${key}.title`)}</h3>
                <p className="mt-1 text-pretty text-muted-foreground">{t(`steps.${key}.body`)}</p>
                {key === "arrive" ? (
                  <p className="mt-2 text-pretty text-sm font-medium text-forest">
                    {t("steps.arrive.hours", { weekdays: range(weekdays), weekends: range(weekends) })}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
          <p className="mt-10 rounded-xl bg-white px-5 py-4 text-foreground/85">
            <strong className="text-forest">{t("steps.reminderTitle")}</strong> {t("steps.reminder")}
          </p>
        </div>
      </section>

      {/* The essentials on the left, the form on the right (section 26.9) */}
      <section className="bg-beige pb-16 lg:pb-24">
        <div className="container mx-auto grid max-w-6xl gap-14 px-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,36rem)] lg:gap-16 lg:px-8">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <dl className="border-t border-forest/20">
              {facts.map((fact) => (
                <div key={fact.key} className="flex flex-col gap-1 border-b border-forest/20 py-4 sm:flex-row sm:items-baseline sm:gap-6">
                  <dt className="font-title text-2xl text-forest">{fact.label}</dt>
                  <dd className="text-sm text-muted-foreground sm:ml-auto sm:max-w-[60%] sm:text-right">
                    {fact.value}
                    {fact.note ? <span className="mt-0.5 block text-xs">{fact.note}</span> : null}
                  </dd>
                </div>
              ))}
            </dl>

            {links.length > 0 ? (
              <div className="mt-12 hidden lg:block">
                <h2 className="mb-4 text-2xl text-forest">{t("links.title")}</h2>
                <LinkList items={links} />
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm md:p-10">
            <h2 className="text-3xl text-forest">{t("form.heading")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("form.subheading")}</p>
            <div className="mt-8">
              <ReservationForm
                tent={tent}
                combos={combos}
                campingPricePerNight={settings.prices.camping}
                maxPeople={maxPeople}
                rules={rules}
              />
            </div>
          </div>

          {/* On phones the other pages come after the form, so the form is reached first. */}
          {links.length > 0 ? (
            <div className="lg:hidden">
              <h2 className="mb-4 text-2xl text-forest">{t("links.title")}</h2>
              <LinkList items={links} />
            </div>
          ) : null}
        </div>
      </section>

      <div className="bg-beige">
        <MountainSilhouette variant="footer" />
      </div>
    </div>
  )
}
