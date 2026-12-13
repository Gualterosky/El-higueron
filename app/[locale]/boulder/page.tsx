import {setRequestLocale} from 'next-intl/server'
import {getTranslations} from 'next-intl/server'
import { Link } from "@/i18n/navigation"
import { CircleDot, Shield, Trees, TrendingUp, AlertTriangle, Footprints, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { assertSectionVisible } from "@/lib/site-settings"
import { BoulderPublications } from "@/components/boulder/boulder-publications"
import { BoulderPostForm } from "@/components/boulder/boulder-post-form"
import { BOULDERS } from "@/lib/boulder/boulders"
import { SitePhoto } from "@/components/media/site-photo"
import { CLOSING_OUTLINE_BUTTON, PageClosing } from "@/components/page-closing"
import { TheCragAreaBanner } from "@/components/thecrag/thecrag-area-banner"

export default async function BoulderPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("boulder", locale)
  const t = await getTranslations('Boulder')

  const boulderLevels = [
    { grade: t('levels.v0.grade'), level: t('levels.v0.level'), description: t('levels.v0.description') },
    { grade: t('levels.v2.grade'), level: t('levels.v2.level'), description: t('levels.v2.description') },
    { grade: t('levels.v4.grade'), level: t('levels.v4.level'), description: t('levels.v4.description') },
    { grade: t('levels.v6.grade'), level: t('levels.v6.level'), description: t('levels.v6.description') },
  ]

  const boulderFeatures = [
    {
      icon: CircleDot,
      title: t('features.blocks.title'),
      description: t('features.blocks.description'),
    },
    {
      icon: Trees,
      title: t('features.nature.title'),
      description: t('features.nature.description'),
    },
    {
      icon: Footprints,
      title: t('features.landing.title'),
      description: t('features.landing.description'),
    },
  ]

  const safetyTips = t.raw('crashpads.tips') as string[]

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative flex min-h-[60vh] items-center justify-center overflow-clip">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="boulderMist" sizes="100vw" priority />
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

      {/* Hero Image Destacada */}
      <section className="relative overflow-hidden">
        <div className="relative aspect-[21/9] w-full">
          <SitePhoto name="boulderFestival" sizes="100vw" className="object-cover object-center" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-forest/80 via-forest/20 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-8 lg:p-16">
            <p className="text-lg font-medium text-white/90 lg:text-2xl">
              {t('banner.caption')}
            </p>
          </div>
        </div>
      </section>

      {/* Introduction */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <CircleDot className="h-5 w-5 text-forest" />
                <span className="text-sm font-medium uppercase tracking-wider text-forest">
                  {t('intro.eyebrow')}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
                {t('intro.title')}
              </h2>
              <p className="mb-6 text-lg leading-relaxed text-muted-foreground">
                {t('intro.p1')}
              </p>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t('intro.p2')}
              </p>
            </div>

            <div className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
              <SitePhoto name="boulderMoss" sizes="(min-width: 1024px) 50vw, 100vw" />
            </div>
          </div>
        </div>
      </section>

      {/* Galería de Boulder */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
              {t('gallery.title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t('gallery.subtitle')}
            </p>
          </div>

          <div className="mb-4 grid gap-4 md:grid-cols-2">
            {(["boulderTall", "boulderEdge"] as const).map((photo) => (
              <div key={photo} className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
                <SitePhoto
                  name={photo}
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="object-cover transition-transform duration-300 hover:scale-105"
                />
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {(["boulderMeadow", "boulderPeople", "boulderTrees"] as const).map((photo) => (
              <div key={photo} className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
                <SitePhoto
                  name={photo}
                  sizes="(min-width: 640px) 33vw, 100vw"
                  className="object-cover transition-transform duration-300 hover:scale-105"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Boulder Features */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
              {t('features.title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t('features.subtitle')}
            </p>
          </div>
          
          <div className="grid gap-8 md:grid-cols-3">
            {boulderFeatures.map((feature) => (
              <Card key={feature.title} className="reveal border-none bg-white shadow-sm">
                <CardContent className="flex flex-col items-center p-8 text-center">
                  <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-forest">
                    <feature.icon className="h-8 w-8 text-white" />
                  </div>
                  <h3 className="mb-3 text-xl font-semibold text-foreground">{feature.title}</h3>
                  <p className="text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Boulder Levels */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <TrendingUp className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t('levels.eyebrow')}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t('levels.title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t('levels.subtitle')}
            </p>
          </div>
          
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {boulderLevels.map((level) => (
              <Card key={level.grade} className="border-border transition-all hover:border-forest hover:shadow-md">
                <CardHeader className="pb-2">
                  <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-lg bg-forest text-lg font-bold text-white">
                    {level.grade}
                  </div>
                  <CardTitle className="text-lg">{level.level}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{level.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Boulders Section */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <CircleDot className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t('boulders.eyebrow')}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t('boulders.title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t('boulders.subtitle')}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BOULDERS.map((boulder) => {
              const maxLevel = boulder.problems.reduce((max, p) => {
                const num = parseInt(p.level.replace('V', ''), 10)
                const maxNum = parseInt(max.replace('V', ''), 10)
                return num > maxNum ? p.level : max
              }, 'V0')
              const boulderListItem = (t.raw('boulders.list') as { name: string; problemCount: string; maxGrade: string }[])[boulder.number - 1]
              return (
                <Link key={boulder.id} href={`/boulder/${boulder.id}`}>
                  <Card className="h-full border-border transition-all hover:border-forest hover:shadow-md">
                    <CardHeader className="pb-2">
                      <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-forest text-sm font-bold text-white">
                        {boulder.number}
                      </div>
                      <span className="text-xs font-semibold text-orange-dark">{maxLevel}</span>
                      <CardTitle className="text-sm leading-tight">{boulderListItem?.name}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-xs text-muted-foreground">{boulderListItem?.problemCount}</p>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>

          <TheCragAreaBanner area="boulder" locale={locale} className="bg-beige" />
        </div>
      </section>

      {/* Crashpads Section */}
      <section className="bg-forest py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
              <SitePhoto name="boulderSpotters" sizes="(min-width: 1024px) 50vw, 100vw" className="object-bottom object-cover" />
            </div>
            
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Shield className="h-5 w-5 text-orange-light" />
                <span className="text-sm font-medium uppercase tracking-wider text-orange-light">
                  {t('crashpads.eyebrow')}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-white md:text-4xl">
                {t('crashpads.title')}
              </h2>
              <p className="mb-6 text-lg leading-relaxed text-white/90">
                {t('crashpads.p1')}
              </p>
              <p className="mb-8 text-lg leading-relaxed text-white/90">
                {t('crashpads.p2')}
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
          </div>
        </div>
      </section>

      {/* Publications Section */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <MessageSquare className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t('posts.eyebrow')}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t('posts.title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t('posts.subtitle')}
            </p>
          </div>

          <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <BoulderPublications locale={locale} />
            </div>

            <div className="rounded-xl bg-white p-6 shadow-sm">
              <h3 className="mb-6 text-lg font-semibold text-foreground">
                {t('posts.formTitle')}
              </h3>
              <BoulderPostForm />
            </div>
          </div>
        </div>
      </section>

      <PageClosing photo="boulderStoneWall" title={t('cta.title')} subtitle={t('cta.subtitle')}>
        <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
          <Link href="/equipos">{t('cta.primary')}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className={CLOSING_OUTLINE_BUTTON}>
          <Link href="/contacto">{t('cta.secondary')}</Link>
        </Button>
      </PageClosing>
    </div>
  )
}
