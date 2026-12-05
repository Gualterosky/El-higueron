import { Tent, Flame, Droplets, Moon, Star, CheckCircle, Backpack, ThermometerSnowflake, MessageSquare } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import Image from "next/image"
import { Link } from "@/i18n/navigation"
import { photoUrl, type PhotoName } from "@/lib/media/photos"
import { TarifasLink } from "@/components/content/tarifas-link"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { assertSectionVisible, getHiddenSections } from "@/lib/site-settings"
import { CampingPublications } from "@/components/camping/camping-publications"
import { CampingPostForm } from "@/components/camping/camping-post-form"
import { SitePhoto } from "@/components/media/site-photo"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { CLOSING_OUTLINE_BUTTON, PageClosing } from "@/components/page-closing"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function CampingPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("camping", locale)
  const t = await getTranslations("Camping")
  const hidden = await getHiddenSections()

  const campingIncludes = [
    {
      icon: Tent,
      title: t("includes.tents.title"),
      description: t("includes.tents.description"),
    },
    {
      icon: Flame,
      title: t("includes.fire.title"),
      description: t("includes.fire.description"),
    },
    {
      icon: Droplets,
      title: t("includes.water.title"),
      description: t("includes.water.description"),
    },
  ]

  const whatToBring = t.raw("bring.items") as string[]

  const atmosphereFeatures = [
    {
      icon: ThermometerSnowflake,
      title: t("atmosphere.cold.title"),
      description: t("atmosphere.cold.description"),
    },
    {
      icon: Star,
      title: t("atmosphere.stars.title"),
      description: t("atmosphere.stars.description"),
    },
    {
      icon: Moon,
      title: t("atmosphere.forest.title"),
      description: t("atmosphere.forest.description"),
    },
  ]

  const shortcuts: { key: string; label: string; photo: PhotoName; href: string }[] = [
    { key: "fire", label: t("hero.shortcuts.fire"), photo: "firepitLogs" as const, href: "#fogatas" },
    ...(hidden.escalada ? [] : [{ key: "climbing", label: t("hero.shortcuts.climbing"), photo: "climberYellow" as const, href: "/escalada" }]),
  ]

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      {/* Cover: title at the top, two photo shortcuts at the bottom (section 26.9) */}
      <section className="relative flex min-h-[80svh] overflow-clip pb-(--silhouette-height) [--silhouette-height:clamp(56px,9vw,130px)]">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="tentMist" sizes="100vw" className="object-cover object-[32%_58%]" priority />
          <div className="absolute inset-0 bg-forest/35 bg-gradient-to-b from-black/30 via-black/15 to-transparent" />
          <MountainSilhouette variant="hero" />
        </div>

        <div className="container relative z-10 mx-auto flex flex-col justify-between gap-10 px-4 pb-6 pt-14 lg:px-8 lg:pt-20">
          <div className="max-w-2xl text-shadow-lg">
            <h1 className="animate-fade-in-up mb-4 text-5xl text-white md:text-6xl lg:text-7xl">
              {t("hero.title")}
            </h1>
            <p className="font-subtitle animate-fade-in-up animation-delay-100 max-w-xl text-pretty text-lg text-white/90 md:text-xl">
              {t("hero.subtitle")}
            </p>
            <div className="animate-fade-in-up animation-delay-200 mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              {!hidden.reservas ? (
                <Button asChild size="lg" className="bg-orange text-white text-shadow-none hover:bg-orange-dark">
                  <Link href="/reservas">{t("cta.reserve")}</Link>
                </Button>
              ) : null}
              <TarifasLink tone="light" />
            </div>
          </div>

          <nav aria-label={t("hero.shortcuts.label")} className="animate-fade-in-up animation-delay-300 flex gap-3 self-end sm:gap-4">
            {shortcuts.map((shortcut) => {
              const card = (
                <>
                  <Image
                    src={photoUrl(shortcut.photo)}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 176px, 144px"
                    className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                  />
                  <span className="absolute inset-0 bg-gradient-to-b from-transparent from-40% to-black/80" />
                  <span className="font-title absolute bottom-2 left-3 text-xl text-white">{shortcut.label}</span>
                </>
              )
              const className =
                "group relative block aspect-[3/4] w-32 overflow-clip rounded-2xl border-[3px] border-white shadow-lg sm:w-36 lg:w-44"
              return shortcut.href.startsWith("#") ? (
                <a key={shortcut.key} href={shortcut.href} className={className}>{card}</a>
              ) : (
                <Link key={shortcut.key} href="/escalada" className={className}>{card}</Link>
              )
            })}
          </nav>
        </div>
      </section>

      {/* Experience Description */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Tent className="h-5 w-5 text-forest" />
                <span className="text-sm font-medium uppercase tracking-wider text-forest">
                  {t("intro.eyebrow")}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
                {t("intro.title")}
              </h2>
              <p className="mb-6 text-lg leading-relaxed text-muted-foreground">
                {t("intro.p1")}
              </p>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t("intro.p2")}
              </p>
            </div>
            
            <div className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
              <SitePhoto name="tentsTwo" sizes="(min-width: 1024px) 50vw, 100vw" />
            </div>
          </div>
        </div>
      </section>

      {/* What's Included */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
              {t("includes.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("includes.subtitle")}
            </p>
          </div>
          
          <div className="grid gap-8 md:grid-cols-3">
            {campingIncludes.map((item) => (
              <Card key={item.title} className="reveal border-none bg-white shadow-sm">
                <CardContent className="flex flex-col items-center p-8 text-center">
                  <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-forest">
                    <item.icon className="h-8 w-8 text-white" />
                  </div>
                  <h3 className="mb-3 text-xl font-semibold text-foreground">{item.title}</h3>
                  <p className="text-muted-foreground">{item.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* What to Bring */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
              <SitePhoto name="tentBlue" sizes="(min-width: 1024px) 50vw, 100vw" />
            </div>
            
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Backpack className="h-5 w-5 text-forest" />
                <span className="text-sm font-medium uppercase tracking-wider text-forest">
                  {t("bring.eyebrow")}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
                {t("bring.title")}
              </h2>
              <p className="mb-8 text-lg leading-relaxed text-muted-foreground">
                {t("bring.intro")}
              </p>
              
              <ul className="grid gap-3 sm:grid-cols-2">
                {whatToBring.map((item, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
                    <span className="text-muted-foreground">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Atmosphere */}
      <section className="bg-forest py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-white md:text-4xl">
              {t("atmosphere.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-white/80">
              {t("atmosphere.subtitle")}
            </p>
          </div>
          
          <div className="grid gap-8 md:grid-cols-3">
            {atmosphereFeatures.map((feature) => (
              <div 
                key={feature.title}
                className="flex flex-col items-center rounded-xl bg-white/10 p-8 text-center backdrop-blur-sm"
              >
                <feature.icon className="mb-4 h-12 w-12 text-orange-light" />
                <h3 className="mb-3 text-xl font-semibold text-white">{feature.title}</h3>
                <p className="text-white/80">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Campfire Section: the "Fogatas" shortcut of the cover lands here */}
      <section id="fogatas" className="scroll-mt-16 py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Flame className="h-5 w-5 text-orange-dark" />
                <span className="text-sm font-medium uppercase tracking-wider text-orange-dark">
                  {t("fire.eyebrow")}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
                {t("fire.title")}
              </h2>
              <p className="mb-6 text-lg leading-relaxed text-muted-foreground">
                {t("fire.p1")}
              </p>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t("fire.p2")}
              </p>
            </div>

            <div className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
              <SitePhoto name="firepitLogs" sizes="(min-width: 1024px) 50vw, 100vw" />
            </div>
          </div>

          {/* Galería de fogatas */}
          <div className="mt-4 grid grid-cols-3 gap-3 sm:mt-12 sm:gap-4">
            {(["firepitGrass", "firepitWood", "firepitAshes"] as const).map((photo) => (
              <div key={photo} className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
                <SitePhoto
                  name={photo}
                  sizes="33vw"
                  className="object-top object-cover transition-transform duration-300 hover:scale-105"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Galería General de Camping */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
              {t("place.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("place.subtitle")}
            </p>
          </div>

          {/* Fila 1: imagen panorámica */}
          <div className="mb-4 relative aspect-[21/9] overflow-hidden rounded-2xl">
            <SitePhoto name="mountainMist" sizes="100vw" />
          </div>

          <div className="mb-4 grid gap-4 md:grid-cols-3">
            {(["tentWhiteClose", "firepitRock", "campTrees"] as const).map((photo) => (
              <div key={photo} className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
                <SitePhoto
                  name={photo}
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="object-cover transition-transform duration-300 hover:scale-105"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {(["stoneGrill", "campMeadowTrees", "campMeadowMist", "campMeadow"] as const).map((photo) => (
              <div key={photo} className="reveal relative aspect-square overflow-hidden rounded-2xl">
                <SitePhoto
                  name={photo}
                  sizes="(min-width: 1024px) 25vw, 50vw"
                  className="object-cover transition-transform duration-300 hover:scale-105"
                />
              </div>
            ))}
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
              <CampingPublications locale={locale} />
            </div>

            <div className="rounded-xl bg-white p-6 shadow-sm">
              <h3 className="mb-6 text-lg font-semibold text-foreground">
                {t("posts.formTitle")}
              </h3>
              <CampingPostForm />
            </div>
          </div>
        </div>
      </section>

      <PageClosing photo="mountainAfternoon" title={t("cta.title")} subtitle={t("cta.subtitle")}>
        {!hidden.reservas ? (
          <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
            <Link href="/reservas">{t("cta.reserve")}</Link>
          </Button>
        ) : (
          <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
            <Link href="/contacto">{t("cta.primary")}</Link>
          </Button>
        )}
        <Button asChild size="lg" variant="outline" className={CLOSING_OUTLINE_BUTTON}>
          <Link href="/visita">{t("cta.secondary")}</Link>
        </Button>
      </PageClosing>
    </div>
  )
}
