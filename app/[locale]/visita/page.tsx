import { MapPin, Clock, Sun, CloudRain, ThermometerSnowflake, Car, CheckCircle } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { assertSectionVisible, getSiteSettings } from "@/lib/site-settings"
import { formatTime } from "@/lib/site-settings/types"
import { whatsappUrl } from "@/lib/legal-info"
import { PARKING_PRICES } from "@/lib/parking"
import { formatCop } from "@/lib/reservas/pricing"
import { SitePhoto } from "@/components/media/site-photo"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { CLOSING_OUTLINE_BUTTON, PageClosing } from "@/components/page-closing"
import { SiteMap } from "@/components/content/site-map"
import { FaqSection } from "@/components/content/faq-section"
import { SeasonNotice } from "@/components/content/season-notice"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function VisitaPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("visita", locale)
  const [t, { openingHours }] = await Promise.all([getTranslations("Visita"), getSiteSettings()])

  const howToGetThere = t.raw("location.items") as string[]
  const priceLocale = locale === "en" ? "en" : "es"

  const weatherSigns = [
    { icon: Sun, label: t("weather.signs.sun") },
    { icon: CloudRain, label: t("weather.signs.rain") },
    { icon: ThermometerSnowflake, label: t("weather.signs.cold") },
  ]

  const clothingList = t.raw("clothing.items") as string[]

  const basicRules = (["nature", "trash", "fire", "safety"] as const).map((key) => ({
    title: t(`rules.${key}.title`),
    description: t(`rules.${key}.description`),
  }))

  // Park hours come from the panel; only activities that exist today (no hikes or workshops).
  const range = (day: { open: string; close: string }) =>
    `${formatTime(day.open, locale)} – ${formatTime(day.close, locale)}`
  const schedule = [
    { category: t("schedule.park"), day: t("schedule.weekdays"), hours: range(openingHours.weekdays) },
    { category: t("schedule.park"), day: t("schedule.weekends"), hours: range(openingHours.weekends) },
    { category: t("schedule.camping"), day: t("schedule.everyDay"), hours: t("schedule.booking") },
  ]

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative flex min-h-[64vh] items-center justify-center overflow-clip pb-(--silhouette-height) [--silhouette-height:clamp(56px,9vw,130px)]">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="wallMountain" sizes="100vw" className="object-cover object-[center_35%]" priority />
          <div className="absolute inset-0 bg-forest/35 bg-gradient-to-b from-black/5 via-black/30 to-transparent" />
          <MountainSilhouette variant="hero" />
        </div>

        <div className="container relative z-10 mx-auto px-4 text-center text-shadow-lg lg:px-8">
          <h1 className="animate-fade-in-up mb-4 text-4xl font-bold tracking-tight text-white md:text-5xl lg:text-6xl">
            {t("hero.title")}
          </h1>
          <p className="animate-fade-in-up animation-delay-100 mx-auto max-w-2xl text-lg text-white/90 md:text-xl">
            {t("hero.subtitle")}
          </p>
        </div>
      </section>

      <SeasonNotice />

      {/* How to Get There */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-forest" />
                <span className="text-sm font-medium uppercase tracking-wider text-forest">
                  {t("location.eyebrow")}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
                {t("location.title")}
              </h2>
              <p className="mb-8 text-lg leading-relaxed text-muted-foreground">
                {t("location.intro")}
              </p>

              <ul className="space-y-4">
                {howToGetThere.map((item, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <Car className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
                    <span className="text-muted-foreground">{item}</span>
                  </li>
                ))}
                <li className="flex items-start gap-3">
                  <Car className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
                  <span className="text-muted-foreground">
                    {t("location.parking", {
                      car: formatCop(PARKING_PRICES.car, priceLocale),
                      motorcycle: formatCop(PARKING_PRICES.motorcycle, priceLocale),
                    })}
                  </span>
                </li>
              </ul>

              <div className="mt-8">
                <Button asChild className="bg-orange text-white hover:bg-orange-dark">
                  <Link href="/contacto">{t("location.cta")}</Link>
                </Button>
              </div>
            </div>

            <SiteMap title={t("location.mapTitle")} />
          </div>
        </div>
      </section>

      {/* Weather & Clothing */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
              {t("weather.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("weather.subtitle")}
            </p>
          </div>

          <ul className="reveal mb-12 grid grid-cols-3 border-y border-forest/20 py-8 text-center">
            {weatherSigns.map((sign) => (
              <li key={sign.label} className="flex flex-col items-center gap-3 px-2">
                <sign.icon aria-hidden="true" className="h-10 w-10 text-forest md:h-14 md:w-14" strokeWidth={1.25} />
                <span className="font-title text-lg text-forest md:text-2xl">{sign.label}</span>
              </li>
            ))}
          </ul>

          <div className="grid gap-10 lg:grid-cols-3 lg:gap-12">
            {(["variable", "clothing"] as const).map((key) => (
              <div key={key} className="reveal">
                <h3 className="font-title mb-3 text-2xl text-foreground">{t(`weather.${key}.title`)}</h3>
                <p className="leading-relaxed text-muted-foreground">{t(`weather.${key}.description`)}</p>
              </div>
            ))}

            <div className="reveal">
              <h3 className="font-title mb-3 text-2xl text-foreground">{t("clothing.cardTitle")}</h3>
              <ul>
                {clothingList.map((item) => (
                  <li key={item} className="flex items-center gap-3 border-b border-forest/15 py-2.5 last:border-none">
                    <CheckCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-forest" />
                    <span className="text-muted-foreground">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Activity Images - Diverse */}
          <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="mountainClouds" sizes="(min-width: 1024px) 25vw, 50vw" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="treeMist" sizes="(min-width: 1024px) 25vw, 50vw" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="climberMist" sizes="(min-width: 1024px) 25vw, 50vw" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="mountainMist" sizes="(min-width: 1024px) 25vw, 50vw" />
            </div>
          </div>
        </div>
      </section>

      {/* Basic Rules */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t("rules.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("rules.subtitle")}
            </p>
          </div>

          <ol className="mx-auto max-w-4xl border-t border-border">
            {basicRules.map((rule, index) => (
              <li
                key={rule.title}
                className="reveal grid grid-cols-[3.5rem_1fr] gap-x-4 border-b border-border py-7 md:grid-cols-[7rem_16rem_1fr] md:items-baseline md:gap-x-6"
              >
                <span aria-hidden="true" className="font-title row-span-2 text-4xl text-forest/60 md:row-span-1 md:text-6xl">
                  {index + 1}
                </span>
                <h3 className="font-title text-xl text-foreground md:text-2xl">{rule.title}</h3>
                <p className="mt-2 text-muted-foreground md:mt-0">{rule.description}</p>
              </li>
            ))}
          </ol>

          {/* Activity Images - Diverse */}
          <div className="mt-12 grid grid-cols-3 gap-3 sm:gap-4">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="bromeliad" sizes="33vw" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="firepitGrass" sizes="33vw" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="stoneSteps" sizes="33vw" />
            </div>
          </div>
        </div>
      </section>

      {/* Schedule */}
      <section className="bg-forest py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Clock className="h-5 w-5 text-orange-light" />
                <span className="text-sm font-medium uppercase tracking-wider text-orange-light">
                  {t("schedule.eyebrow")}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-white md:text-4xl">
                {t("schedule.title")}
              </h2>
              <p className="mb-8 text-lg leading-relaxed text-white/90">
                {t("schedule.intro")}
              </p>

              <div className="space-y-3">
                {schedule.map((item, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between rounded-lg bg-white/10 px-4 py-3"
                  >
                    <div>
                      <span className="block text-xs font-semibold uppercase tracking-wider text-orange-light">{item.category}</span>
                      <span className="font-medium text-white">{item.day}</span>
                    </div>
                    <span className="text-sm text-white/80">{item.hours}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
              <SitePhoto name="climberYellow" sizes="(min-width: 1024px) 50vw, 100vw" />
            </div>
          </div>

          {/* Activities Gallery */}
          <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="boulderFestival" sizes="(min-width: 1024px) 25vw, 50vw" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="tentWhite" sizes="(min-width: 1024px) 25vw, 50vw" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="climberHigh" sizes="(min-width: 1024px) 25vw, 50vw" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <SitePhoto name="meadowArrow" sizes="(min-width: 1024px) 25vw, 50vw" />
            </div>
          </div>
        </div>
      </section>

      <FaqSection />

      <PageClosing photo="mountainCloudy" title={t("cta.title")} subtitle={t("cta.subtitle")}>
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
