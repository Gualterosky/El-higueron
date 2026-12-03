import {setRequestLocale} from 'next-intl/server'
import {getTranslations} from 'next-intl/server'
import { Link } from "@/i18n/navigation"
import { ArrowRight, MapPin, Sparkles, Trees } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getHiddenSections } from "@/lib/site-settings"
import { PublicReviewsSection } from "@/components/reviews/public-reviews-section"
import { SitePhoto } from "@/components/media/site-photo"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { CLOSING_OUTLINE_BUTTON, PageClosing } from "@/components/page-closing"
import type { PhotoName } from "@/lib/media/photos"
import { LEGAL_INFO } from "@/lib/legal-info"
import { cn } from "@/lib/utils"

type Experience = {
  key: "escalada" | "boulder" | "camping" | "senderismo" | "talleres"
  /** null: there is no photo of it yet. */
  photo: PhotoName | null
  tag?: string
  href?: "/escalada" | "/boulder" | "/camping"
}

/** Size of each tile so that the mosaic never leaves a hole (sections can be hidden). */
function tileSpan(index: number, total: number) {
  if (index === 0) return "lg:col-span-2 lg:row-span-2"
  if (total === 2) return "lg:col-span-2 lg:row-span-2"
  if (total === 3 || (total === 4 && index === 3)) return "lg:col-span-2"
  return ""
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('Home')
  const tLegal = await getTranslations('Legal')
  const hidden = await getHiddenSections()

  const allExperiences: Experience[] = [
    { key: "escalada", photo: "climberYellow", tag: t('experiences.escalada.tag'), href: "/escalada" },
    { key: "boulder", photo: "boulderFestival", tag: t('experiences.boulder.tag'), href: "/boulder" },
    { key: "camping", photo: "tentWhite", tag: t('experiences.camping.tag'), href: "/camping" },
    { key: "senderismo", photo: "stoneSteps", tag: t('experiences.senderismo.tag') },
    { key: "talleres", photo: null },
  ]
  const experiences = allExperiences.filter(
    ({ key }) => !((key === "escalada" || key === "boulder" || key === "camping") && hidden[key]),
  )

  const adventures = ([
    { key: "escalada", href: "/escalada", photo: "wallTwoClimbers" },
    { key: "camping", href: "/camping", photo: "tentMist" },
  ] as const).filter(({ key }) => !hidden[key])

  const showEquipos = !hidden.equipos
  const showGaleria = !hidden.galeria
  const showVisita = !hidden.visita
  const showReservas = !hidden.reservas

  return (
    <>
      {/* Hero Section */}
      <section className="relative flex min-h-[88svh] items-end overflow-clip bg-forest">
        <SitePhoto
          name="mountainMist"
          sizes="100vw"
          className="object-cover object-[35%_center]"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/25 from-10% via-black/60 via-40% to-black/10" />
        <MountainSilhouette variant="hero" className="text-beige" />

        <div className="container relative z-10 mx-auto px-4 pb-[calc(var(--silhouette-height)+1.5rem)] pt-32 lg:px-8">
          <h1 className="animate-fade-in-up mb-5 max-w-4xl text-balance text-4xl text-white md:text-5xl lg:text-6xl">
            {t('hero.title')}
          </h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mb-8 max-w-2xl text-pretty text-lg text-white/90 md:text-xl">
            {t('hero.subtitle')}
          </p>
          {showVisita || showReservas ? (
            <div className="animate-fade-in-up animation-delay-200 flex flex-col gap-3 sm:flex-row">
              {showReservas ? (
                <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
                  <Link href="/reservas">{t('hero.reserve')}</Link>
                </Button>
              ) : null}
              {showVisita ? (
                <Button
                  asChild
                  size="lg"
                  className={showReservas ? CLOSING_OUTLINE_BUTTON : "bg-orange text-white hover:bg-orange-dark"}
                  variant={showReservas ? "outline" : "default"}
                >
                  <Link href="/visita">{t('hero.cta')}</Link>
                </Button>
              ) : null}
            </div>
          ) : null}
          <p className="animate-fade-in-up animation-delay-300 mt-6 text-xs font-medium tracking-wide text-white/80">
            {tLegal('hero', { rnt: LEGAL_INFO.rnt })}
          </p>
        </div>
      </section>

      {/* Experiences: swipe on phones, mosaic on computers */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
              {t('experiences.title')}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t('experiences.subtitle')}
            </p>
          </div>

          <ul
            aria-label={t('experiences.title')}
            tabIndex={experiences.some((exp) => exp.href) ? undefined : 0}
            className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 lg:mx-0 lg:grid lg:auto-rows-[21rem] lg:grid-cols-4 lg:overflow-visible lg:p-0"
          >
            {experiences.map((exp, index) => {
              const content = (
                <>
                  {exp.photo ? (
                    <>
                      <SitePhoto
                        name={exp.photo}
                        sizes={
                          index === 0
                            ? "(min-width: 1024px) 50vw, 80vw"
                            : "(min-width: 1024px) 25vw, 80vw"
                        }
                        className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent" />
                    </>
                  ) : (
                    <Sparkles aria-hidden="true" className="absolute right-5 top-5 h-12 w-12 text-white/25" />
                  )}
                  {exp.href ? (
                    <span aria-hidden="true" className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white transition-colors group-hover:bg-white group-hover:text-forest">
                      <ArrowRight className="h-5 w-5" />
                    </span>
                  ) : null}
                  <div className="relative p-5 text-white">
                    {exp.tag ? (
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/85">{exp.tag}</p>
                    ) : null}
                    <h3 className={cn("font-title mb-1.5 text-2xl", index === 0 && "lg:text-4xl")}>
                      {t(`experiences.${exp.key}.title`)}
                    </h3>
                    <p className={cn("text-sm text-white/90", index === 0 && "lg:max-w-md lg:text-base")}>
                      {t(`experiences.${exp.key}.description`)}
                    </p>
                  </div>
                </>
              )
              const tile = "group relative flex h-full min-h-96 items-end overflow-hidden rounded-2xl bg-forest lg:min-h-0"
              return (
                <li
                  key={exp.key}
                  className={cn("w-[80%] max-w-sm shrink-0 snap-start lg:w-auto lg:max-w-none", tileSpan(index, experiences.length))}
                >
                  {exp.href ? (
                    <Link href={exp.href} className={tile}>{content}</Link>
                  ) : (
                    <div className={tile}>{content}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      {/* Adventures: the photo under the cursor grows */}
      {adventures.length > 0 ? (
        <section className="py-20 lg:py-28">
          <div className="container mx-auto px-4 lg:px-8">
            <div className="reveal mb-12 text-center">
              <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
                {t('adventures.title')}
              </h2>
              <p className="mx-auto max-w-2xl text-muted-foreground">
                {t('adventures.subtitle')}
              </p>
            </div>

            <div className="flex flex-col gap-4 md:h-[30rem] md:flex-row">
              {adventures.map((adventure) => (
                <Link
                  key={adventure.key}
                  href={adventure.href}
                  className="group relative flex h-80 items-end overflow-hidden rounded-2xl bg-forest transition-[flex-grow] duration-500 ease-out md:h-auto md:min-w-0 md:flex-1 md:hover:grow-[1.6] md:focus-visible:grow-[1.6] motion-reduce:transition-none"
                >
                  <SitePhoto name={adventure.photo} sizes="(min-width: 768px) 62vw, 100vw" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="relative p-6 text-white lg:p-8">
                    <h3 className="font-title mb-3 text-3xl lg:text-4xl">{t(`adventures.${adventure.key}.title`)}</h3>
                    <span className="inline-flex items-center gap-2 font-medium underline-offset-4 group-hover:underline">
                      {t(`adventures.${adventure.key}.cta`)}
                      <ArrowRight aria-hidden="true" className="h-5 w-5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* About Section */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div className="reveal relative pb-12 pr-10 sm:pb-16 sm:pr-20">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
                <SitePhoto name="boulderMist" sizes="(min-width: 1024px) 45vw, 90vw" />
              </div>
              <div className="absolute bottom-0 right-0 aspect-[3/4] w-[38%] overflow-hidden rounded-2xl border-4 border-beige sm:border-8">
                <SitePhoto name="bromeliad" sizes="(min-width: 1024px) 20vw, 38vw" />
              </div>
            </div>

            <div>
              <div className="mb-4 flex items-center gap-2">
                <Trees className="h-5 w-5 text-forest" />
                <span className="text-sm font-medium uppercase tracking-wider text-forest">
                  {t('about.eyebrow')}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
                {t('about.title')}
              </h2>
              <p className="mb-6 text-lg leading-relaxed text-muted-foreground">
                {t('about.p1')}
              </p>
              <p className="mb-8 text-lg leading-relaxed text-muted-foreground">
                {t('about.p2')}
              </p>
              <div className="mb-8 flex items-center gap-2 text-forest">
                <MapPin className="h-5 w-5" />
                <span className="font-medium">{t('about.location')}</span>
              </div>
              <Button asChild size="lg" className="bg-forest text-white hover:bg-forest/90">
                <Link href="/el-lugar">{t('about.cta')}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Equipment CTA */}
      {showEquipos ? (
        <section className="bg-forest py-14 lg:py-20">
          <div className="container mx-auto px-4 text-center lg:px-8">
            <h2 className="mb-4 text-2xl font-bold text-white md:text-3xl">
              {t('equipment.title')}
            </h2>
            <p className="mx-auto mb-8 max-w-xl text-white/90">
              {t('equipment.description')}
            </p>
            <Button asChild size="lg" className="bg-white text-forest hover:bg-white/90">
              <Link href="/equipos">{t('equipment.cta')}</Link>
            </Button>
          </div>
        </section>
      ) : null}

      {/* Gallery Preview */}
      {showGaleria ? (
        <section className="py-20 lg:py-28">
          <div className="container mx-auto px-4 lg:px-8">
            <div className="reveal mb-12 text-center">
              <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
                {t('gallery.title')}
              </h2>
              <p className="mx-auto max-w-2xl text-muted-foreground">
                {t('gallery.subtitle')}
              </p>
            </div>

            <div className="grid auto-rows-[10rem] grid-cols-2 gap-4 sm:auto-rows-[14rem] lg:auto-rows-[16rem] lg:grid-cols-4">
              {([
                { photo: "boulderMoss", span: "col-span-2 lg:row-span-2" },
                { photo: "climberBelayer", span: "" },
                { photo: "treeMist", span: "row-span-2" },
                { photo: "tentBlue", span: "" },
              ] as const).map(({ photo, span }) => (
                <div key={photo} className={cn("reveal relative overflow-hidden rounded-2xl", span)}>
                  <SitePhoto
                    name={photo}
                    sizes={photo === "boulderMoss" ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"}
                  />
                </div>
              ))}
            </div>

            <div className="mt-10 text-center">
              <Button asChild variant="outline" className="border-forest text-forest hover:bg-forest hover:text-white">
                <Link href="/galeria">{t('gallery.cta')}</Link>
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      <PublicReviewsSection />

      <PageClosing photo="mountainAfternoon" title={t('cta.title')} subtitle={t('cta.description')}>
        <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
          <Link href="/contacto">{t('cta.primary')}</Link>
        </Button>
        {showVisita ? (
          <Button asChild size="lg" variant="outline" className={CLOSING_OUTLINE_BUTTON}>
            <Link href="/visita">{t('cta.secondary')}</Link>
          </Button>
        ) : null}
      </PageClosing>
    </>
  )
}
