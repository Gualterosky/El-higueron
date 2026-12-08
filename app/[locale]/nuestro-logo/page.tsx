import type { Metadata } from "next"
import type { ReactNode } from "react"
import { ArrowDown, Flower2, Leaf, Mountain, TreeDeciduous } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { SiteLogo } from "@/components/site-logo"
import { SitePhoto } from "@/components/media/site-photo"
import { SEASON_BACKGROUND } from "@/components/content/season-notice"
import { LogoExplorer, type LogoExplorerStep } from "@/components/content/logo-explorer"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { assertSectionVisible, getSiteSettings } from "@/lib/site-settings"
import { SEASONS } from "@/lib/site-settings/types"
import { cn } from "@/lib/utils"

type Props = {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Season" })
  return { title: t("meta.title"), description: t("meta.description") }
}

/**
 * Only the rows the owner confirmed (system_architecture.md, 7.4). "fair" = poco recomendable,
 * which does not mean closed.
 */
const ACTIVITIES = [
  { key: "water", invierno: "ideal", verano: "avoid" },
  { key: "camping", invierno: "fair", verano: "ideal" },
  { key: "climbing", invierno: "fair", verano: "ideal" },
] as const

const RATING_CLASS = { ideal: "font-semibold text-forest", fair: "text-orange-dark", avoid: "text-orange-dark" } as const

/** "Nuestro logo": what each logo says about the season (system_architecture.md, 26.10). */
export default async function NuestroLogoPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("logo", locale)
  const [t, settings] = await Promise.all([getTranslations("Season"), getSiteSettings()])
  const { season, hiddenSections: hidden } = settings

  const actions = [
    { key: "reservas", href: "/reservas", label: t("page.actions.reservas") },
    { key: "camping", href: "/camping", label: t("page.actions.camping") },
    { key: "escalada", href: "/escalada", label: t("page.actions.escalada") },
  ] as const

  const italic = { i: (chunks: ReactNode) => <i>{chunks}</i> }
  const steps: LogoExplorerStep[] = [
    {
      key: "leaf",
      label: t("explorer.steps.leaf.label"),
      title: t("explorer.steps.leaf.title"),
      body: t.rich("explorer.steps.leaf.body", italic),
      facts: (["scientific", "local", "common"] as const).map((fact) => ({
        label: t(`explorer.steps.leaf.facts.${fact}`),
        value: t.rich(`explorer.steps.leaf.facts.${fact}Value`, italic),
      })),
    },
    ...(["paw", "climber", "mountain", "tent"] as const).map((key) => ({
      key,
      label: t(`explorer.steps.${key}.label`),
      title: t(`explorer.steps.${key}.title`),
      body: t(`explorer.steps.${key}.body`),
    })),
  ]

  // About the tree itself (Herbario JBB records and the owner's notes, section 26.14)
  const treeCards = [
    { key: "where", icon: Mountain },
    { key: "size", icon: TreeDeciduous },
    { key: "leaves", icon: Leaf },
    { key: "fruits", icon: Flower2 },
  ] as const

  return (
    <div className="flex flex-col">
      {/* The logo of now, big, with its season */}
      <section className={cn("pb-16 pt-20 lg:pb-24 lg:pt-28", SEASON_BACKGROUND[season])}>
        <div className="container mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:px-8">
          <div className="flex justify-center rounded-3xl bg-white/70 p-8">
            <SiteLogo season={season} alt={t(`logoAlt.${season}`)} priority className="h-56 w-auto md:h-72" />
          </div>
          <div>
            <h1 className="animate-fade-in-up text-balance text-5xl text-forest md:text-6xl">{t("page.title")}</h1>
            <p className="font-subtitle animate-fade-in-up animation-delay-100 mt-5 text-pretty text-lg text-foreground/85">
              {t("page.subtitle")}
            </p>
            <p className="animate-fade-in-up animation-delay-200 mt-6 inline-block rounded-full bg-forest px-4 py-1.5 text-sm font-semibold text-white">
              {t(`page.now.${season}`)}
            </p>
            <a
              href="#que-hay-en-el-logo"
              className="animate-fade-in-up animation-delay-200 mt-6 flex w-fit items-center gap-2 font-semibold text-forest underline underline-offset-4"
            >
              <ArrowDown className="size-4" aria-hidden="true" />
              {t("explorer.jump")}
            </a>
          </div>
        </div>
      </section>

      {/* What the logo means, full screen and interactive (system_architecture.md, 26.11) */}
      <section
        id="que-hay-en-el-logo"
        aria-labelledby="que-hay-en-el-logo-title"
        className="flex min-h-svh scroll-mt-16 items-center bg-forest py-16 text-white lg:py-20"
      >
        <div className="container mx-auto max-w-6xl px-4 lg:px-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-orange-light">{t("explorer.eyebrow")}</p>
          <h2 id="que-hay-en-el-logo-title" className="mt-2 text-balance text-4xl text-white md:text-6xl">
            {t("explorer.title")}
          </h2>
          <p className="font-subtitle mt-4 max-w-2xl text-pretty text-lg text-white/85">{t("explorer.intro")}</p>
          <div className="mt-10">
            <LogoExplorer
              season={season}
              steps={steps}
              texts={{
                imageAlt: t("explorer.imageAlt"),
                hint: t("explorer.hint"),
                previous: t("explorer.previous"),
                next: t("explorer.next"),
                restart: t("explorer.restart"),
                show: t("explorer.show"),
                counter: t.raw("explorer.counter") as string,
              }}
            />
          </div>
          <div className="mt-16 border-t border-white/15 pt-12 lg:mt-20">
            <p className="text-sm font-semibold uppercase tracking-widest text-orange-light">{t("tree.eyebrow")}</p>
            <h3 className="font-title mt-2 text-3xl text-white md:text-4xl">{t("tree.title")}</h3>
            <p className="mt-3 max-w-3xl text-pretty text-white/85">{t("tree.intro")}</p>
            <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
              {/* A real leaf from the park, next to what is said about it */}
              <figure className="reveal">
                <div className="relative mx-auto aspect-[3/4] max-w-sm overflow-clip rounded-2xl shadow-2xl shadow-black/30 lg:max-w-none">
                  <SitePhoto name="higueronLeaf" sizes="(min-width: 1024px) 36vw, (min-width: 640px) 384px, 90vw" />
                </div>
                <figcaption className="mx-auto mt-3 max-w-sm text-pretty text-sm text-white/75 lg:max-w-none">
                  {t("tree.leafCaption")}
                </figcaption>
              </figure>
              <ul className="grid gap-4 sm:grid-cols-2">
                {treeCards.map(({ key, icon: Icon }) => (
                  <li key={key} className="rounded-2xl bg-white/10 p-5">
                    <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-orange text-white">
                      <Icon className="size-5" />
                    </span>
                    <h4 className="font-title mt-4 text-xl text-white">{t(`tree.cards.${key}.title`)}</h4>
                    <p className="mt-2 text-pretty text-sm leading-relaxed text-white/85">{t(`tree.cards.${key}.body`)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <a href="#temporadas" className="mt-12 inline-flex items-center gap-2 text-white/85 underline underline-offset-4 hover:text-white">
            <ArrowDown className="size-4" aria-hidden="true" />
            {t("explorer.seasonsLink")}
          </a>
        </div>
      </section>

      {/* The two logos side by side */}
      <section id="temporadas" className="scroll-mt-16 py-20 lg:py-24">
        <div className="container mx-auto max-w-5xl px-4 lg:px-8">
          <h2 className="reveal mb-10 text-center text-3xl text-forest md:text-4xl">{t("page.both")}</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            {SEASONS.map((item) => (
              <article
                key={item}
                className={cn(
                  "reveal flex flex-col items-center rounded-2xl p-8 text-center",
                  SEASON_BACKGROUND[item],
                  item === season && "ring-4 ring-forest",
                )}
              >
                <SiteLogo season={item} alt={t(`logoAlt.${item}`)} className="h-40 w-auto" />
                <h3 className="font-title mt-5 text-2xl text-forest">{t(`seasons.${item}.name`)}</h3>
                <p className="mt-2 text-pretty text-foreground/85">{t(`seasons.${item}.meaning`)}</p>
                {item === season ? (
                  <p className="mt-3 text-sm font-semibold text-forest">{t("page.current")}</p>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* What to do in each season */}
      <section className="bg-beige py-20 lg:py-24">
        <div className="container mx-auto max-w-4xl px-4 lg:px-8">
          <h2 className="reveal mb-8 text-3xl text-forest md:text-4xl">{t("page.tableTitle")}</h2>
          <div className="reveal overflow-x-auto rounded-xl bg-white">
            <table className="w-full min-w-[28rem] text-left">
              <thead className="bg-forest text-white">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">{t("page.activity")}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t("seasons.invierno.name")}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t("seasons.verano.name")}</th>
                </tr>
              </thead>
              <tbody>
                {ACTIVITIES.map((row) => (
                  <tr key={row.key} className="border-t border-border">
                    <th scope="row" className="px-4 py-3 font-medium">{t(`page.activities.${row.key}`)}</th>
                    <td className={cn("px-4 py-3", RATING_CLASS[row.invierno])}>{t(`page.ratings.${row.invierno}`)}</td>
                    <td className={cn("px-4 py-3", RATING_CLASS[row.verano])}>{t(`page.ratings.${row.verano}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{t("page.fairNote")}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t("weatherWarning")}</p>

          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            {actions
              .filter(({ key }) => !hidden[key])
              .map((action, index) => (
                <Button
                  key={action.key}
                  asChild
                  size="lg"
                  variant={index === 0 ? "default" : "outline"}
                  className={
                    index === 0
                      ? "bg-orange text-white hover:bg-orange-dark"
                      : "border-forest text-forest hover:bg-forest hover:text-white"
                  }
                >
                  <Link href={action.href}>{action.label}</Link>
                </Button>
              ))}
          </div>
        </div>
      </section>

      <div className="bg-beige">
        <MountainSilhouette variant="footer" />
      </div>
    </div>
  )
}
