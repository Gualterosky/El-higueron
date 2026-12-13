import {setRequestLocale} from 'next-intl/server'
import {getTranslations} from 'next-intl/server'
import Image from "next/image"
import { Link } from "@/i18n/navigation"
import { CircleDot, Shield, Trees, TrendingUp, AlertTriangle, Footprints, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { assertSectionVisible } from "@/lib/site-settings"
import { BoulderPublications } from "@/components/boulder/boulder-publications"
import { BoulderPostForm } from "@/components/boulder/boulder-post-form"
import { BOULDERS } from "@/lib/boulder/boulders"
import { BoulderSector, type SectorBlock } from "@/components/boulder/boulder-sector"
import { GradeBadge } from "@/components/grades/grade-badge"
import { hardestLevel } from "@/lib/grades"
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
  const tSector = await getTranslations('BoulderSector')

  const tBlock = await getTranslations('BoulderRoute')
  const sectorBlocks: SectorBlock[] = BOULDERS.map((boulder) => {
    const problemNames = tBlock.raw(`${boulder.id}.problems`) as { name: string }[]
    return {
      id: boulder.id,
      number: boulder.number,
      name: tBlock(`${boulder.id}.name`),
      problems: boulder.problems.map((problem, index) => ({
        id: problem.id,
        name: problemNames[index]?.name ?? problem.id,
        grade: problem.level,
      })),
    }
  })
  const allGrades = BOULDERS.flatMap((boulder) => boulder.problems.map((problem) => Number.parseInt(problem.level.replace(/\D/g, ''), 10)))
  const heroStats = [
    { value: String(BOULDERS.length), label: t('hero.stats.blocks') },
    { value: String(allGrades.length), label: t('hero.stats.problems') },
    { value: `V${Math.min(...allGrades)}–V${Math.max(...allGrades)}`, label: t('hero.stats.levels') },
  ]

  return (
    <div className="flex flex-col">
      {/* Cover (B4): photo with the title at the bottom left and the sector in three figures */}
      <section className="relative flex min-h-[78svh] items-end overflow-clip">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="boulderMist" sizes="100vw" priority />
          <div className="absolute inset-0 bg-[#08100b]/50" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        </div>

        <div className="container relative z-10 mx-auto px-4 pb-14 text-shadow-lg lg:px-8 lg:pb-16">
          <h1 className="animate-fade-in-up mb-4 max-w-3xl text-5xl leading-[1.05] text-white md:text-6xl lg:text-7xl">
            {t('hero.title')}
          </h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 max-w-xl text-lg text-white/90 md:text-xl">
            {t('hero.subtitle')}
          </p>
          <dl className="animate-fade-in-up animation-delay-200 mt-8 flex max-w-2xl flex-wrap gap-x-12 gap-y-4 border-t border-white/30 pt-5">
            {heroStats.map((stat) => (
              <div key={stat.label}>
                <dd className="font-title text-4xl text-white md:text-5xl">{stat.value}</dd>
                <dt className="text-sm text-white/85">{stat.label}</dt>
              </div>
            ))}
          </dl>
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

      {/* The sector: made-up map + V scale, then the four blocks (system_architecture.md, section 40) */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <CircleDot aria-hidden="true" className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {tSector('eyebrow')}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {tSector('title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {tSector('subtitle')}
            </p>
          </div>

          <BoulderSector blocks={sectorBlocks} />
        </div>

        <div className="mt-20">
          <div className="container mx-auto px-4 lg:px-8">
            <h2 className="mb-2 text-3xl font-bold text-foreground md:text-4xl">{t('carousel.title')}</h2>
            <p className="mb-8 text-muted-foreground">{t('carousel.subtitle')}</p>
          </div>
          <ul
            aria-label={t('carousel.region')}
            className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 lg:px-[max(2rem,calc((100%-80rem)/2+2rem))]"
          >
            {BOULDERS.map((boulder, index) => {
              const info = sectorBlocks[index]
              const grades = boulder.problems.map((problem) => problem.level)
              const numbers = grades.map((grade) => Number.parseInt(grade.replace(/\D/g, ''), 10))
              const low = Math.min(...numbers)
              const high = Math.max(...numbers)
              const level = hardestLevel(grades)
              return (
                <li key={boulder.id} className="w-72 shrink-0 snap-start sm:w-80">
                  <Link
                    href={`/boulder/${boulder.id}`}
                    className="group block overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-md"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-forest/10">
                      <Image
                        src={boulder.image}
                        alt=""
                        fill
                        sizes="20rem"
                        className="object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none"
                      />
                      <span aria-hidden="true" className="absolute bottom-3 left-4 font-title text-7xl leading-none text-white drop-shadow-md">
                        {boulder.number}
                      </span>
                      <GradeBadge
                        grade={low === high ? `V${low}` : `V${low}–V${high}`}
                        level={level}
                        className="absolute right-3 top-3"
                      />
                    </div>
                    <div className="p-5">
                      <h3 className="font-title text-2xl text-forest">{info?.name}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t('boulders.list.' + index + '.problemCount')}
                      </p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="container mx-auto mt-4 px-4 lg:px-8">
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
