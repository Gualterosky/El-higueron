import type { Metadata } from "next"
import type { ReactNode } from "react"
import { Banknote, Car, Check, X } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { assertSectionVisible, getSiteSettings } from "@/lib/site-settings"
import { getCampingTentInfo, getEquipmentCategoryPriceRanges } from "@/lib/equipos/item-queries"
import { OTHER_CATEGORY, categoryName } from "@/lib/equipos/categories"
import { getEquipmentCategories } from "@/lib/equipos/category-queries"
import { formatCop } from "@/lib/reservas/pricing"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { cn } from "@/lib/utils"

// Prices come from the admin panel and the equipment inventory.
export const dynamic = "force-dynamic"

type Props = {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Tarifas" })
  return { title: t("meta.title"), description: t("meta.description") }
}

type Line = { key: string; text: string; included: boolean }

type PriceCard = {
  key: "escalada" | "camping" | "equipos"
  title: string
  price: string
  unit: string
  lines: Line[]
  action?: { href: "/escalada" | "/reservas" | "/equipos"; label: string }
  main?: boolean
}

/** All the prices in one place (system_architecture.md, section 26.10). */
export default async function TarifasPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("tarifas", locale)
  const priceLocale = locale === "en" ? "en" : "es"
  const [t, categories, settings, tent, ranges] = await Promise.all([
    getTranslations("Tarifas"),
    getEquipmentCategories(),
    getSiteSettings(),
    getCampingTentInfo(),
    getEquipmentCategoryPriceRanges().catch((error: unknown) => {
      console.error("[tarifas] equipment prices could not be loaded:", error)
      return new Map<string, { minPrice: number; maxPrice: number }>()
    }),
  ])
  const hidden = settings.hiddenSections
  const cop = (value: number) => formatCop(value, priceLocale)
  const parking = { car: settings.prices.parkingCar, motorcycle: settings.prices.parkingMotorcycle }

  const equipmentLines: Line[] = categories.flatMap(({ id }) => {
    const range = id === OTHER_CATEGORY ? undefined : ranges.get(id)
    if (!range) return []
    const price = range.minPrice === range.maxPrice
      ? t("equipos.perDay", { price: cop(range.minPrice) })
      : t("equipos.rangePerDay", { min: cop(range.minPrice), max: cop(range.maxPrice) })
    return [{ key: id, text: `${categoryName(categories, id, locale)}: ${price}`, included: true }]
  })
  const lowest = [...ranges.values()].reduce<number | null>(
    (low, range) => (low == null || range.minPrice < low ? range.minPrice : low),
    null,
  )

  const allCards: PriceCard[] = [
    {
      key: "escalada",
      title: t("escalada.title"),
      price: cop(settings.prices.climbing),
      unit: t("escalada.unit"),
      lines: [
        { key: "wall", text: t("escalada.wall"), included: true },
        { key: "boulder", text: t("escalada.boulder"), included: true },
        { key: "trails", text: t("escalada.trails"), included: true },
        { key: "facilities", text: t("escalada.facilities"), included: true },
        { key: "gear", text: t("escalada.gear"), included: false },
        { key: "insurance", text: t("escalada.insurance"), included: false },
      ],
      action: { href: "/escalada", label: t("escalada.cta") },
    },
    {
      key: "camping",
      title: t("camping.title"),
      price: cop(settings.prices.camping),
      unit: t("camping.unit"),
      main: true,
      lines: [
        { key: "space", text: t("camping.space"), included: true },
        { key: "fire", text: t("camping.fire"), included: true },
        { key: "water", text: t("camping.water"), included: true },
        {
          key: "tent",
          text: tent?.pricePerNight != null ? t("camping.tentPrice", { price: cop(tent.pricePerNight) }) : t("camping.tent"),
          included: false,
        },
        // Camping includes climbing (owner, 2026-12-06): who camps can climb during the stay.
        { key: "climbing", text: t("camping.climbing"), included: true },
      ],
      action: hidden.reservas ? undefined : { href: "/reservas", label: t("camping.cta") },
    },
    {
      key: "equipos",
      title: t("equipos.title"),
      price: lowest != null ? t("equipos.from", { price: cop(lowest) }) : t("equipos.byItem"),
      unit: t("equipos.unit"),
      lines: equipmentLines.length ? equipmentLines : [{ key: "none", text: t("equipos.none"), included: true }],
      action: { href: "/equipos", label: t("equipos.cta") },
    },
  ]
  const cards = allCards.filter(({ key }) => !hidden[key])

  return (
    <div className="flex flex-col">
      <section className="bg-beige pb-16 pt-20 lg:pb-24 lg:pt-28">
        <div className="container mx-auto max-w-6xl px-4 lg:px-8">
          <h1 className="animate-fade-in-up text-balance text-6xl text-forest md:text-8xl">{t("hero.title")}</h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mt-6 max-w-2xl text-pretty text-lg text-muted-foreground">
            {t("hero.subtitle")}
          </p>

          <div className={cn("mt-12 grid gap-5", cards.length === 3 ? "lg:grid-cols-3" : "md:grid-cols-2")}>
            {cards.map((card) => (
              <article
                key={card.key}
                className={cn(
                  "reveal flex flex-col rounded-2xl p-7",
                  card.main ? "bg-forest text-white" : "bg-white text-foreground",
                )}
              >
                <h2 className={cn("text-2xl", card.main ? "text-white" : "text-forest")}>{card.title}</h2>
                <p className={cn("font-title mt-3 text-4xl md:text-5xl", card.main ? "text-orange-light" : "text-orange-dark")}>
                  {card.price}
                </p>
                <p className={cn("text-sm", card.main ? "text-white/85" : "text-muted-foreground")}>{card.unit}</p>

                <ul className="mt-6">
                  {card.lines.map((line) => (
                    <PriceLine
                      key={line.key}
                      included={line.included}
                      main={card.main}
                      label={line.included ? t("included") : t("notIncluded")}
                    >
                      {line.text}
                    </PriceLine>
                  ))}
                </ul>

                {card.action ? (
                  <div className="mt-auto pt-7">
                    <Button
                      asChild
                      className={cn(
                        "w-full",
                        card.main
                          ? "bg-orange text-white hover:bg-orange-dark"
                          : "border-forest text-forest hover:bg-forest hover:text-white",
                      )}
                      variant={card.main ? "default" : "outline"}
                    >
                      <Link href={card.action.href}>{card.action.label}</Link>
                    </Button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>

          {/* Parking and how to pay: they apply to every visit (system_architecture.md, 26.12) */}
          <div className="reveal mt-5 grid gap-6 rounded-2xl bg-white p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center">
            <div className="flex items-start gap-4">
              <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-forest/10 text-forest">
                <Car className="size-5" />
              </span>
              <div>
                <h2 className="text-2xl text-forest">{t("parking.title")}</h2>
                <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-1">
                  {(["car", "motorcycle"] as const).map((vehicle) => (
                    <div key={vehicle} className="flex items-baseline gap-2">
                      <dt className="text-muted-foreground">{t(`parking.${vehicle}`)}</dt>
                      <dd className="font-title text-2xl text-orange-dark">{cop(parking[vehicle])}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-sm text-muted-foreground">{t("parking.unit")}</p>
              </div>
            </div>
            <p className="flex items-start gap-3 border-t border-forest/15 pt-5 text-foreground/85 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <Banknote className="mt-0.5 size-5 shrink-0 text-forest" aria-hidden="true" />
              {t("payment")}
            </p>
          </div>

          <p className="mt-8 max-w-3xl text-sm text-muted-foreground">
            {t("note")}{" "}
            <Link href="/terminos-y-condiciones" className="text-forest underline underline-offset-2">
              {t("terms")}
            </Link>
          </p>
        </div>
      </section>

      <div className="bg-beige">
        <MountainSilhouette variant="footer" />
      </div>
    </div>
  )
}

function PriceLine({
  included,
  main,
  label,
  children,
}: {
  included: boolean
  main?: boolean
  /** Read aloud before the line, since the icon is hidden. */
  label: string
  children: ReactNode
}) {
  const Icon = included ? Check : X
  return (
    <li
      className={cn(
        "flex gap-3 border-t py-2.5",
        main ? "border-white/20" : "border-forest/15",
        !included && (main ? "text-white/85" : "text-muted-foreground"),
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          included ? (main ? "text-orange-light" : "text-forest") : main ? "text-orange-light" : "text-orange-dark",
        )}
        aria-hidden="true"
      />
      <span>
        <span className="sr-only">{label} </span>
        {children}
      </span>
    </li>
  )
}
