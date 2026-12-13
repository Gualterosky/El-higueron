import { unstable_rethrow } from "next/navigation"
import {setRequestLocale} from 'next-intl/server'
import {getTranslations} from 'next-intl/server'
import { Link } from "@/i18n/navigation"
import { Mountain, Shield, AlertTriangle, CircleDot, Package, DollarSign, Users, CheckCircle, XCircle } from "lucide-react"
import { TarifasLink } from "@/components/content/tarifas-link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ProfessionalGuides } from "@/components/guias/professional-guides"
import { getAllGuides } from "@/lib/guias/queries"
import { assertSectionVisible, getSiteSettings } from "@/lib/site-settings"
import { SitePhoto } from "@/components/media/site-photo"
import { CLOSING_OUTLINE_BUTTON, PageClosing } from "@/components/page-closing"

// Entry rates are edited from the admin panel and must not be baked into HTML.
export const dynamic = "force-dynamic"

export default async function EscaladaPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("escalada", locale)
  const t = await getTranslations('Escalada')
  const { hiddenSections: hidden, prices } = await getSiteSettings()
  // A failure here only hides the guides: the rest of the page does not need them.
  const guides = await getAllGuides().catch((error: unknown) => {
    unstable_rethrow(error)
    console.error("[escalada] the guides could not be loaded:", error)
    return []
  })

  const climbingModalities = [
    {
      title: t('modalities.muro.title'),
      description: t('modalities.muro.description'),
      icon: Mountain,
      href: "/muro" as const,
      photo: "climberYellow" as const,
      routes: t('modalities.muro.routes'),
      height: t('modalities.muro.height'),
      section: "muro" as const,
    },
    {
      title: t('modalities.boulder.title'),
      description: t('modalities.boulder.description'),
      icon: CircleDot,
      href: "/boulder" as const,
      photo: "boulderFestival" as const,
      routes: t('modalities.boulder.routes'),
      height: t('modalities.boulder.height'),
      section: "boulder" as const,
    },
  ].filter((modality) => !hidden[modality.section])

  const includedInEntry = [
    { item: t('pricing.includes.accessWall'), included: true },
    { item: t('pricing.includes.accessBoulder'), included: true },
    { item: t('pricing.includes.trails'), included: true },
    { item: t('pricing.includes.facilities'), included: true },
    { item: t('pricing.includes.insurance'), included: false },
    { item: t('pricing.includes.gear'), included: false },
  ]

  const experiencedHref = !hidden.muro ? "/muro" : !hidden.boulder ? "/boulder" : null
  const visitorProfiles = [
    { key: "first" as const, href: "#guias-profesionales", label: t('profiles.first.cta') },
    {
      key: "expert" as const,
      href: experiencedHref,
      label: !hidden.muro ? t('profiles.expert.ctaMuro') : t('profiles.expert.ctaBoulder'),
    },

  ]

  const beginnersItems = t.raw('beginners.items') as string[]
  const safetyTips = t.raw('safety.tips') as string[]

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative flex min-h-[60vh] items-center justify-center overflow-clip">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="wallTwoClimbers" sizes="100vw" className="object-cover object-[center_62%]" priority />
          <div className="absolute inset-0 bg-forest/35 bg-gradient-to-b from-black/5 via-black/30 to-transparent" />
        </div>

        <div className="container relative z-10 mx-auto px-4 text-center text-shadow-lg lg:px-8">
          <h1 className="animate-fade-in-up mb-4 text-4xl text-white md:text-5xl lg:text-6xl">
            {t('hero.title')}
          </h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mx-auto max-w-2xl text-lg text-white/90 md:text-xl">
            {t('hero.subtitle')}
          </p>
        </div>
      </section>

      {/* How are you coming? (system_architecture.md, section 40) */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <Users aria-hidden="true" className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t('profiles.eyebrow')}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t('profiles.title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">{t('profiles.subtitle')}</p>
          </div>

          <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
            {visitorProfiles.map((profile, index) => (
              <Card key={profile.key} className="border-border">
                <CardHeader>
                  <span aria-hidden="true" className="font-title text-6xl leading-none text-orange-dark">
                    {index + 1}
                  </span>
                  <CardTitle className="font-title text-2xl font-normal text-forest">
                    {t(`profiles.${profile.key}.title`)}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">{t(`profiles.${profile.key}.text`)}</p>
                </CardHeader>
                <CardContent className="flex h-full flex-col gap-5">
                  <ul className="space-y-2.5">
                    {(t.raw(`profiles.${profile.key}.items`) as string[]).map((item) => (
                      <li key={item} className="flex items-start gap-2 text-sm text-foreground">
                        <CheckCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  {profile.href ? (
                    <Button asChild variant="outline" className="mt-auto h-auto min-h-9 whitespace-normal border-forest text-forest hover:bg-forest hover:text-white">
                      {profile.href.startsWith("#") ? (
                        <a href={profile.href}>{profile.label}</a>
                      ) : (
                        <Link href={profile.href as "/muro"}>{profile.label}</Link>
                      )}
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>
      {/* Climbing Modalities */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <Mountain className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t('modalities.eyebrow')}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t('modalities.title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t('modalities.subtitle')}
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-2">
            {climbingModalities.map((modality) => (
              <Card key={modality.title} className="group overflow-hidden border-border pt-0 transition-all hover:border-forest hover:shadow-lg">
                <div className="relative aspect-video overflow-hidden">
                  <SitePhoto
                    name={modality.photo}
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  <div className="absolute bottom-4 left-4 flex items-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange">
                      <modality.icon className="h-5 w-5 text-white" />
                    </div>
                    <span className="font-semibold text-white">{modality.title}</span>
                  </div>
                </div>
                <CardContent className="p-6">
                  <p className="mb-4 text-muted-foreground">{modality.description}</p>
                  <div className="mb-6 flex gap-6 text-sm">
                    <div>
                      <span className="block font-semibold text-foreground">{modality.routes}</span>
                      <span className="text-muted-foreground">{t('modalities.availableLabel')}</span>
                    </div>
                    <div>
                      <span className="block font-semibold text-foreground">{modality.height}</span>
                      <span className="text-muted-foreground">{t('modalities.heightLabel')}</span>
                    </div>
                  </div>
                  <Button asChild className="w-full bg-forest text-white hover:bg-forest/90">
                    <Link href={modality.href}>{t('modalities.cta')}</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-forest" />
                <span className="text-sm font-medium uppercase tracking-wider text-forest">
                  {t('pricing.eyebrow')}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
                {t('pricing.title')}
              </h2>

              {/* The price as an entry ticket; the number comes from the admin panel */}
              <div className="relative mb-8 overflow-hidden rounded-2xl bg-white shadow-sm">
                <div className="p-8 pb-6">
                  <p className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    {t('pricing.ticketLabel')}
                  </p>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-title text-6xl leading-none text-forest">
                      ${new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CO").format(prices.climbing)}
                    </span>
                    <span className="text-muted-foreground">{t('pricing.unit')}</span>
                  </div>
                </div>

                <div aria-hidden="true" className="relative">
                  <div className="mx-6 border-t-2 border-dashed border-border" />
                  <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-beige" />
                  <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-beige" />
                </div>

                <div className="p-8 pt-6">
                  <h3 className="mb-4 font-semibold text-foreground">{t('pricing.includesTitle')}</h3>
                  <ul className="space-y-3">
                    {includedInEntry.map((item) => (
                      <li key={item.item} className="flex items-center gap-3">
                        {item.included ? (
                          <CheckCircle aria-hidden="true" className="h-5 w-5 shrink-0 text-green-700" />
                        ) : (
                          <XCircle aria-hidden="true" className="h-5 w-5 shrink-0 text-red-600" />
                        )}
                        <span className={item.included ? "text-foreground" : "text-muted-foreground"}>
                          {item.item}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="rounded-xl border border-orange/30 bg-orange/10 p-6">
                <div className="mb-3 flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-orange-dark" />
                  <span className="font-semibold text-foreground">{t('pricing.important')}</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {t('pricing.importantText')}
                </p>
              </div>
              <TarifasLink className="mt-6" />
            </div>

            <div className="space-y-6">
              {/* For Beginners */}
              <Card className="border-forest bg-forest text-white">
                <CardHeader>
                  <div className="mb-2 flex items-center gap-2">
                    <Users className="h-5 w-5 text-orange-light" />
                    <span className="text-sm font-medium uppercase tracking-wider text-orange-light">
                      {t('beginners.eyebrow')}
                    </span>
                  </div>
                  <CardTitle className="font-title text-2xl font-normal text-white">
                    {t('beginners.title')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-white/90">
                    {t('beginners.body')}
                  </p>
                  <ul className="space-y-2 text-white/90">
                    {beginnersItems.map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 shrink-0 text-orange-light" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <Button asChild size="lg" className="h-auto min-h-10 w-full whitespace-normal bg-orange text-white hover:bg-orange-dark">
                    <a href="#guias-profesionales">{t('guides.cta')}</a>
                  </Button>
                </CardContent>
              </Card>

              {/* Equipment Rental */}
              <Card className="border-border">
                <CardHeader>
                  <div className="mb-2 flex items-center gap-2">
                    <Package className="h-5 w-5 text-forest" />
                    <span className="text-sm font-medium uppercase tracking-wider text-forest">
                      {t('rental.eyebrow')}
                    </span>
                  </div>
                  <CardTitle className="text-xl">
                    {t('rental.title')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-muted-foreground">
                    {t('rental.body')}
                  </p>
                  <Button asChild variant="outline" className="h-auto min-h-9 w-full whitespace-normal border-forest text-forest hover:bg-forest hover:text-white">
                    <Link href="/equipos">{t('rental.cta')}</Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Professional Guides Section */}
      <ProfessionalGuides guides={guides} />

      {/* Safety Section */}
      <section className="bg-forest py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Shield className="h-5 w-5 text-orange-light" />
                <span className="text-sm font-medium uppercase tracking-wider text-orange-light">
                  {t('safety.eyebrow')}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-white md:text-4xl">
                {t('safety.title')}
              </h2>
              <p className="mb-8 text-lg leading-relaxed text-white/90">
                {t('safety.intro')}
              </p>

              <ul className="space-y-3">
                {safetyTips.map((tip, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-light" />
                    <span className="text-white/90">{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
              <SitePhoto name="helmetsGroup" sizes="(min-width: 1024px) 50vw, 100vw" />
            </div>
          </div>
        </div>
      </section>

      <PageClosing photo="wallMountain" title={t('cta.title')} subtitle={t('cta.subtitle')}>
        {!hidden.muro ? (
          <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
            <Link href="/muro">{t('cta.primary')}</Link>
          </Button>
        ) : null}
        {!hidden.visita ? (
          <Button asChild size="lg" variant="outline" className={CLOSING_OUTLINE_BUTTON}>
            <Link href="/visita">{t('cta.secondary')}</Link>
          </Button>
        ) : null}
      </PageClosing>
    </div>
  )
}
