import Image from "next/image"
import { Wrench, MessageCircle } from "lucide-react"
import { unstable_rethrow } from "next/navigation"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { TarifasLink } from "@/components/content/tarifas-link"
import { Button } from "@/components/ui/button"
import { assertSectionVisible } from "@/lib/site-settings"
import { whatsappUrl } from "@/lib/legal-info"
import { categoryName } from "@/lib/equipos/categories"
import { getEquipmentCategories } from "@/lib/equipos/category-queries"
import { getPublicCombos } from "@/lib/equipos/combo-queries"
import { comboPartLabel, comboPartPrices } from "@/lib/equipos/combos"
import { getPublicEquipmentItems } from "@/lib/equipos/item-queries"
import { buildPublicCatalog } from "@/lib/equipos/public-catalog"
import {
  EquipmentCategoryCard,
  type EquipmentCardItem,
  type EquipmentCardSize,
} from "@/components/equipos/equipment-category-card"
import { EquipmentComboCard } from "@/components/equipos/equipment-combo-card"
import { EquipmentComments } from "@/components/equipos/equipment-comments"
import { EquipmentPostForm } from "@/components/equipos/equipment-post-form"
import { R2_BASE_URL } from "@/lib/media/r2-url"
import { SitePhoto } from "@/components/media/site-photo"
import { CLOSING_OUTLINE_BUTTON, PageClosing } from "@/components/page-closing"

type Props = {
  params: Promise<{ locale: string }>
}

const CURRENCY_FORMATTER = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
})

function parseSizeValue(size: string): number {
  return Number.parseFloat(size.replace(",", "."))
}

function compareSizesDesc(a: string, b: string): number {
  const na = parseSizeValue(a)
  const nb = parseSizeValue(b)
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return nb - na
  return b.localeCompare(a)
}

/** null when the database fails: saying "0 available" would be false. */
async function loadInventory() {
  try {
    const [items, combos, allCategories] = await Promise.all([
      getPublicEquipmentItems(),
      getPublicCombos(),
      getEquipmentCategories(),
    ])
    return { categories: buildPublicCatalog(items, allCategories), combos, allCategories }
  } catch (error) {
    unstable_rethrow(error)
    console.error("[equipos] the inventory could not be loaded:", error)
    return null
  }
}

export default async function EquiposPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("equipos", locale)
  const [t, tError, inventory] = await Promise.all([
    getTranslations("Equipos"),
    getTranslations("ErrorPage"),
    loadInventory(),
  ])

  const importantNotes = t.raw("notes.items") as string[]

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative flex min-h-[50vh] items-center justify-center overflow-clip">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="wallGroup" sizes="100vw" priority />
          <div className="absolute inset-0 bg-forest/35 bg-gradient-to-b from-black/5 via-black/30 to-transparent" />
        </div>
        
        <div className="container relative z-10 mx-auto px-4 text-center text-shadow-lg lg:px-8">
          <h1 className="animate-fade-in-up mb-4 text-4xl text-white md:text-5xl lg:text-6xl">
            {t("hero.title")}
          </h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mx-auto max-w-2xl text-lg text-white/90 md:text-xl">
            {t("hero.subtitle")}
          </p>
        </div>
      </section>

      {/* Introduction */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <Wrench className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t("intro.eyebrow")}
              </span>
            </div>
            <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
              {t("intro.title")}
            </h2>
            <p className="text-lg leading-relaxed text-muted-foreground">
              {t("intro.body")}
            </p>
          </div>
        </div>
      </section>

      {/* Equipment List */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
              {t("list.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("list.subtitle")}
            </p>
          </div>
          
          {inventory === null ? (
            <p role="status" className="text-center text-muted-foreground">
              {tError("inventoryUnavailable")}
            </p>
          ) : inventory.categories.length === 0 && inventory.combos.length === 0 ? (
            <p className="text-center text-muted-foreground">{t("empty")}</p>
          ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {inventory.categories.map(({ category, available: items, imageUrl, price }) => {
              // Without any size written down, the names say more than an empty list of sizes.
              const isSized = category.hasSizes && items.some((item) => item.talla?.trim())

              let sizes: EquipmentCardSize[] | undefined
              let uniqueCount = 0
              let groupedItems: EquipmentCardItem[] = []
              const totalAvailable = items.length

              if (isSized) {
                const counts = new Map<string, number>()
                for (const item of items) {
                  const talla = item.talla?.trim()
                  if (!talla) continue
                  if (talla.startsWith("ID-")) uniqueCount++
                  else counts.set(talla, (counts.get(talla) ?? 0) + 1)
                }
                sizes = [...counts].map(([size, count]) => ({ size, count }))
                sizes.sort((a, b) => compareSizesDesc(a.size, b.size))
              } else {
                const counts = new Map<string, number>()
                for (const item of items) counts.set(item.name, (counts.get(item.name) ?? 0) + 1)
                groupedItems = [...counts].map(([name, count]) => ({ name, count }))
              }

              const priceText = price
                ? price.min === price.max
                  ? t("pricePerDay", { price: CURRENCY_FORMATTER.format(price.min) })
                  : t("priceRange", {
                      min: CURRENCY_FORMATTER.format(price.min),
                      max: CURRENCY_FORMATTER.format(price.max),
                    })
                : null

              return (
                <EquipmentCategoryCard
                  key={category.id}
                  name={categoryName(inventory.allCategories, category.id, locale)}
                  imageUrl={imageUrl}
                  totalAvailable={totalAvailable}
                  sizes={sizes}
                  uniqueCount={uniqueCount}
                  items={groupedItems}
                  priceText={priceText}
                  labels={{
                    available: t("availableCount", { count: totalAvailable }),
                    noAvailability: t("noAvailability"),
                    sizes: t("sizesLabel"),
                    items: t("itemsLabel"),
                    uniqueSize: t("uniqueSizeCount", { count: uniqueCount }),
                    more: (count) => t("moreItems", { count }),
                  }}
                />
              )
            })}
          </div>
          )}

          {inventory && inventory.combos.length > 0 ? (
            <div className="mt-16">
              <div className="reveal mb-12 text-center">
                <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">{t("combos.title")}</h2>
                <p className="mx-auto max-w-2xl text-muted-foreground">{t("combos.subtitle")}</p>
              </div>
              {/* Centered, because there are usually fewer combos than columns. */}
              <div className="flex flex-wrap justify-center gap-6 *:w-full sm:*:w-[calc(50%-0.75rem)] lg:*:w-[calc((100%-3rem)/3)]">
                {inventory.combos.map((combo) => {
                  const prices = comboPartPrices(
                    combo.price,
                    combo.parts.map((part, index) => ({ quantity: part.quantity, listPrice: combo.partListPrices[index] })),
                  )
                  return (
                  <EquipmentComboCard
                    key={combo.id}
                    name={combo.name}
                    imageUrl={combo.imageUrl}
                    partImages={combo.partImages}
                    available={combo.availableNow > 0}
                    parts={combo.parts.map((part, index) => {
                      const label = comboPartLabel(
                        categoryName(inventory.allCategories, part.category, locale),
                        part.category,
                        part.modelName,
                      )
                      const { normal, inCombo } = prices[index]
                      return {
                        id: part.id,
                        text: `${part.quantity} × ${label}`,
                        normal: normal == null ? null : CURRENCY_FORMATTER.format(normal),
                        inCombo: inCombo == null ? null : CURRENCY_FORMATTER.format(inCombo),
                      }
                    })}
                    priceText={t("pricePerDay", { price: CURRENCY_FORMATTER.format(combo.price) })}
                    savings={
                      combo.listPrice != null && combo.listPrice > combo.price
                        ? {
                            separately: CURRENCY_FORMATTER.format(combo.listPrice),
                            combo: CURRENCY_FORMATTER.format(combo.price),
                            amount: t("combos.savings", {
                              amount: CURRENCY_FORMATTER.format(combo.listPrice - combo.price),
                            }),
                          }
                        : null
                    }
                    labels={{
                      availability:
                        combo.availableNow > 0
                          ? t("availableCount", { count: combo.availableNow })
                          : t("noAvailability"),
                      includes: t("combos.includes"),
                      separately: t("combos.separately"),
                      inCombo: t("combos.inCombo"),
                      normalPrice: t("combos.normalPrice"),
                      comboPrice: t("combos.comboPrice"),
                    }}
                  />
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-10 text-center">
            <TarifasLink />
          </div>
        </div>
      </section>

      {/* Comments */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <MessageCircle className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t("posts.eyebrow")}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t("posts.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("posts.subtitle")}
            </p>
          </div>

          <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <EquipmentComments locale={locale} />
            </div>

            <div className="rounded-xl bg-beige p-6 shadow-sm">
              <h3 className="mb-6 text-lg font-semibold text-foreground">
                {t("posts.formTitle")}
              </h3>
              <EquipmentPostForm />
            </div>
          </div>
        </div>
      </section>

      {/* Important Notes */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted">
              <Image
                src={`${R2_BASE_URL}/Equipos/crashpad%202c.png`}
                alt={t("notes.imageAlt")}
                fill
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover"
              />
            </div>
            
            <div>
              <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
                {t("notes.title")}
              </h2>
              <p className="mb-8 text-lg leading-relaxed text-muted-foreground">
                {t("notes.intro")}
              </p>
              
              <ul className="space-y-4">
                {importantNotes.map((note, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-forest" />
                    <span className="text-muted-foreground">{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <PageClosing photo="wallSun" title={t("cta.title")} subtitle={t("cta.subtitle")}>
        <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
          <Link href="/contacto">{t("cta.primary")}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className={CLOSING_OUTLINE_BUTTON}>
          <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer">
            {t("cta.whatsapp")}
          </a>
        </Button>
      </PageClosing>
    </div>
  )
}
