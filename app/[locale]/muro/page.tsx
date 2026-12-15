import { ArrowDown, Mountain, Shield, AlertTriangle, MapPin, Anchor, Route, MessageSquare } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Link } from "@/i18n/navigation"
import { WallExplorer } from "@/components/muro/wall-explorer"
import { AscentForm } from "@/components/muro/ascent-form"
import { AllRoutesPublications } from "@/components/muro/all-routes-publications"
import RouteGuideSection from "./RouteGuideSection"
import { SitePhoto } from "@/components/media/site-photo"
import { CLOSING_OUTLINE_BUTTON, PageClosing } from "@/components/page-closing"
import { WALL_MAX_HEIGHT } from "@/lib/muro/profile"
import { getMuroSummary } from "@/lib/muro/routes"
import { TheCragAreaBanner } from "@/components/thecrag/thecrag-area-banner"

type RouteItem = {
  name: string
  level: string
  height: string
}

type Props = {
  params: Promise<{ locale: string }>
}

const wallFeatureIcons = [Mountain, Anchor, Route] as const
const wallFeatureKeys = ["rock", "routes", "levels"] as const

export default async function MuroPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations("Muro")

  const routes = t.raw("routes.list") as RouteItem[]
  const safetyTips = t.raw("safety.tips") as string[]

  // Counted from the route catalog, so the cover changes when a route is added. Shown as "+15":
  // there are more routes being opened that can already be climbed (owner, 2026-12-06).
  const summary = getMuroSummary()
  const coverData = [
    { key: "routes", value: `+${summary.routes}`, label: t("hero.data.routes") },
    ...(summary.easiest && summary.hardest
      ? [{
          key: "levels",
          value: t("hero.data.range", { easiest: summary.easiest, hardest: summary.hardest }),
          label: t("hero.data.levels"),
        }]
      : []),
  ]

  const wallFeatures = wallFeatureKeys.map((key, index) => ({
    icon: wallFeatureIcons[index],
    title: t(`features.${key}.title`),
    description: t(`features.${key}.description`),
  }))

  return (
    <div className="flex flex-col">
      {/* Cover: the wall with its figures over the photo (section 26.9) */}
      <section className="relative flex min-h-[78svh] items-end overflow-clip">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="wallSun" sizes="100vw" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 via-50% to-black/10" />
        </div>

        <div className="container relative z-10 mx-auto px-4 pb-14 lg:pb-20 pt-32 text-shadow-lg lg:px-8">
          <h1 className="animate-fade-in-up mb-4 max-w-4xl text-balance text-5xl text-white md:text-6xl lg:text-7xl">
            {t("hero.title")}
          </h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 max-w-2xl text-pretty text-lg text-white/90 md:text-xl">
            {t("hero.subtitle")}
          </p>
          <dl className="animate-fade-in-up animation-delay-200 mt-8 flex max-w-2xl flex-wrap gap-x-12 gap-y-4 border-t border-white/30 pt-5">
            {coverData.map((item) => (
              <div key={item.key} className="flex flex-col-reverse">
                <dt className="text-sm text-white/80">{item.label}</dt>
                <dd className="font-title text-3xl text-white md:text-4xl">{item.value}</dd>
              </div>
            ))}
          </dl>
          <Button asChild size="lg" className="animate-fade-in-up animation-delay-200 mt-8 bg-orange text-white text-shadow-none hover:bg-orange-dark">
            <a href="#topo">
              {t("hero.seeRoutes")}
              <ArrowDown aria-hidden="true" className="ml-2 h-4 w-4" />
            </a>
          </Button>
        </div>
      </section>

      {/* The wall and its routes, right after the cover */}
      <section id="topo" className="scroll-mt-16 py-16 lg:py-24">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="mb-8 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <Route className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t("routes.eyebrow")}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t("routes.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("routes.subtitle")}
            </p>
          </div>

          <p className="mx-auto mb-10 flex max-w-6xl items-start gap-3 rounded-xl border border-orange/40 bg-orange/10 px-4 py-3 text-sm leading-relaxed text-foreground">
            <Shield aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-orange-dark" />
            <span>
              {t("safety.notice", { meters: WALL_MAX_HEIGHT })}{" "}
              <a href="#seguridad" className="font-semibold text-forest underline underline-offset-2">
                {t("safety.noticeLink")}
              </a>
            </span>
          </p>

          <WallExplorer
            routes={routes.map((route, index) => ({
              ...route,
              id: `MBS${String(index + 1).padStart(2, "0")}`,
            }))}
          />

          <TheCragAreaBanner area="muro" locale={locale} className="bg-beige" />
        </div>
      </section>

      <RouteGuideSection />

      {/* Safety Section */}
      <section id="seguridad" className="scroll-mt-16 bg-forest py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Shield className="h-5 w-5 text-orange-light" />
                <span className="text-sm font-medium uppercase tracking-wider text-orange-light">
                  {t("safety.eyebrow")}
                </span>
              </div>
              <h2 className="mb-6 text-3xl font-bold text-white md:text-4xl">
                {t("safety.title")}
              </h2>
              <p className="mb-8 text-lg leading-relaxed text-white/90">
                {t("safety.intro")}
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
              <SitePhoto name="climberBelayer" sizes="(min-width: 1024px) 50vw, 100vw" className="object-bottom object-cover" />
            </div>
          </div>
        </div>
      </section>

      {/* Introduction */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Mountain className="h-5 w-5 text-forest" />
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
              <SitePhoto name="climberPockets" sizes="(min-width: 1024px) 50vw, 100vw" />
            </div>
          </div>
        </div>
      </section>

      {/* Wall Features */}
      <section className="bg-beige py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="reveal mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold text-forest md:text-4xl">
              {t("features.title")}
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              {t("features.subtitle")}
            </p>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {wallFeatures.map((feature) => (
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

      {/* Location Section */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div className="reveal relative aspect-[4/3] overflow-hidden rounded-2xl">
              <SitePhoto name="wallForest" sizes="(min-width: 1024px) 50vw, 100vw" />
            </div>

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
              <p className="mb-6 text-lg leading-relaxed text-muted-foreground">
                {t("location.p1")}
              </p>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t("location.p2")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Publications Section (aggregated across all 15 routes) */}
      <section className="bg-beige py-20 lg:py-28">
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
              <AllRoutesPublications locale={locale} />
            </div>

            <div className="rounded-xl bg-white p-6 shadow-sm">
              <h3 className="mb-6 text-lg font-semibold text-foreground">
                {t("posts.formTitle")}
              </h3>
              <AscentForm />
            </div>
          </div>
        </div>
      </section>

      <PageClosing photo="wallGroup" title={t("cta.title")} subtitle={t("cta.subtitle")}>
        <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
          <Link href="/equipos">{t("cta.primary")}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className={CLOSING_OUTLINE_BUTTON}>
          <Link href="/visita">{t("cta.secondary")}</Link>
        </Button>
      </PageClosing>
    </div>
  )
}
