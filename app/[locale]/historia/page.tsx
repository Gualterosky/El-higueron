import type { Metadata } from "next"
import type { ReactNode } from "react"
import {
  ArrowRight,
  Car,
  Flame,
  Footprints,
  ImageIcon,
  Moon,
  Pickaxe,
  ScanSearch,
  ShieldCheck,
  Tent,
  Trash2,
  Wrench,
} from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { assertSectionVisible, getSiteSettings } from "@/lib/site-settings"
import { SitePhoto } from "@/components/media/site-photo"
import { SiteLogo } from "@/components/site-logo"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { MountainDiagram } from "@/components/historia/mountain-diagram"
import { ChapterNav } from "@/components/historia/chapter-nav"
import { BeforeAfter } from "@/components/historia/before-after"
import type { PhotoName } from "@/lib/media/photos"
import { getMuroRoutePath } from "@/lib/muro/routes"
import { cn } from "@/lib/utils"

type Props = {
  params: Promise<{ locale: string }>
}

type Tone = "dark" | "light"

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Historia" })
  return { title: t("meta.title"), description: t("meta.description") }
}

/**
 * Photos the owner will add later (system_architecture.md, 29). Until then each one is an empty,
 * labelled space. To fill one: add the photo to the catalog (lib/media/photos.ts, with its
 * description in both languages) and put its name here instead of null.
 */
const PENDING_PHOTOS: Record<"mountain" | "cats" | "virgin" | "before" | "after", PhotoName | null> = {
  mountain: null,
  cats: null,
  virgin: null,
  before: null,
  after: null,
}

/** Chapters in reading order: anchor of the section and key of its texts (Historia.chapters). */
const CHAPTERS = [
  { id: "la-via", key: "via" },
  { id: "guayara", key: "guayara" },
  { id: "anos-oscuros", key: "dark" },
  { id: "la-apertura", key: "opening" },
  { id: "bendito-sea", key: "blessed" },
  { id: "el-boulder", key: "boulder" },
  { id: "quedarse", key: "stay" },
  { id: "el-parque", key: "park" },
] as const

/** Routes whose name tells part of the story; the name itself comes from MuroRoute. */
const ROUTES = [
  { key: "bendito", id: "MBS09" },
  { key: "perdidos", id: "MBS05" },
  { key: "destructor", id: "MBS10" },
  { key: "gnomos", id: "MBS13" },
] as const

/** Figures of the Choachí Flash Festival (sponsors' file of the 2025 festival). */
const FLASH_STATS = [
  { key: "climbers", value: "82" },
  { key: "sponsors", value: "23" },
  { key: "routes", value: "12" },
  { key: "bolts", value: "+150" },
] as const

/**
 * "Nuestra historia": the story of the mountain told in chapters, from the dynamite of the 1950s
 * to the park of 2026. The page goes from dark to light while scrolling, as the place did
 * (system_architecture.md, 29).
 */
export default async function HistoriaPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  // Draft: hidden until the admin turns it on in Panel > Contenido > Secciones del sitio.
  await assertSectionVisible("historia", locale)
  const [t, tRoute, settings] = await Promise.all([
    getTranslations("Historia"),
    getTranslations("MuroRoute"),
    getSiteSettings(),
  ])
  const { season, hiddenSections: hidden } = settings
  const italic = { i: (chunks: ReactNode) => <i>{chunks}</i> }
  const pending = (what: string) => t("photoPending", { what })

  return (
    <div className="flex flex-col [--history-dusk:oklch(0.27_0.045_150)] [--history-night:oklch(0.15_0.015_150)]">
      <section className="relative flex min-h-[50vh] items-center justify-center overflow-clip pb-(--silhouette-height) [--silhouette-height:clamp(56px,9vw,130px)]">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="mountainCloudy" sizes="100vw" priority />
          <div className="absolute inset-0 bg-forest/35 bg-gradient-to-b from-black/5 via-black/30 to-transparent" />
          <MountainSilhouette variant="hero" className="text-(--history-dusk)" />
        </div>

        <div className="container relative z-10 mx-auto px-4 text-center text-shadow-lg lg:px-8">
          <h1 className="animate-fade-in-up mb-4 text-5xl text-white md:text-6xl lg:text-7xl">{t("hero.title")}</h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mx-auto max-w-2xl text-lg text-white/90 md:text-xl">
            {t("hero.subtitle")}
          </p>
        </div>
      </section>

      {/* The story. The index stays under the navbar while it is on screen; the line on the left
          fills while scrolling and each chapter's dot lights up (.timeline* in globals.css). */}
      <div className="historia-story relative">
        <ChapterNav
          label={t("nav.label")}
          chapters={CHAPTERS.map(({ id, key }) => ({
            id,
            date: t(`chapters.${key}.date`),
            label: t(`chapters.${key}.nav`),
          }))}
        />

        <ol className="timeline isolate">
          {/* 1. The road and the dynamite */}
          <Chapter id="la-via" className="-mt-px bg-linear-to-b from-(--history-dusk) to-(--history-night) text-white">
            <ChapterHeader tone="dark" date={t("chapters.via.date")} title={t("chapters.via.title")} />
            <div className="mt-8 grid gap-8 md:grid-cols-2 md:items-start">
              <Prose tone="dark">
                <p>{t("chapters.via.p1")}</p>
                <p>{t("chapters.via.p2")}</p>
                <p>{t("chapters.via.p3")}</p>
              </Prose>
              <PhotoSlot
                tone="dark"
                photo={PENDING_PHOTOS.mountain}
                label={pending(t("chapters.via.photos.mountain"))}
                sizes="(min-width: 768px) 40vw, 90vw"
                className="reveal aspect-[4/3]"
              />
            </div>

            <div className="reveal mt-12">
              <MountainDiagram
                texts={{
                  title: t("chapters.via.diagram.title"),
                  description: t("chapters.via.diagram.description"),
                  note: t("chapters.via.diagram.note"),
                  road: t("chapters.via.diagram.road"),
                  cats: t("chapters.via.diagram.cats"),
                  virgin: t("chapters.via.diagram.virgin"),
                  wall: t("chapters.via.diagram.wall"),
                  rocks: t("chapters.via.diagram.rocks"),
                }}
              />
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <PhotoSlot
                tone="dark"
                photo={PENDING_PHOTOS.cats}
                label={pending(t("chapters.via.photos.cats"))}
                sizes="(min-width: 640px) 40vw, 90vw"
                className="reveal aspect-[4/3]"
              />
              <PhotoSlot
                tone="dark"
                photo={PENDING_PHOTOS.virgin}
                label={pending(t("chapters.via.photos.virgin"))}
                sizes="(min-width: 640px) 40vw, 90vw"
                className="reveal aspect-[4/3]"
              />
            </div>

            {/* Where those rocks are today */}
            <div className="reveal mt-12 grid gap-4 rounded-3xl bg-white/5 p-4 ring-1 ring-white/10 sm:grid-cols-2 sm:p-6 lg:grid-cols-[1fr_1fr_1.2fr] lg:items-center">
              <Photo name="boulderMeadow" sizes="(min-width: 1024px) 26vw, (min-width: 640px) 42vw, 90vw" className="aspect-[4/3]" />
              <Photo name="boulderMoss" sizes="(min-width: 1024px) 26vw, (min-width: 640px) 42vw, 90vw" className="aspect-[4/3]" />
              <div className="sm:col-span-2 lg:col-span-1">
                <p className="text-pretty text-lg leading-relaxed text-white/90">{t("chapters.via.rocks")}</p>
                {!hidden.boulder ? <StoryLink tone="dark" href="/boulder">{t("chapters.via.rocksLink")}</StoryLink> : null}
              </div>
            </div>
          </Chapter>

          {/* 2. Guayara */}
          <Chapter id="guayara" className="bg-(--history-night) text-white">
            <ChapterHeader tone="dark" date={t("chapters.guayara.date")} title={t("chapters.guayara.title")} />
            <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start">
              <Prose tone="dark">
                <p>{t("chapters.guayara.p1")}</p>
                <p>{t("chapters.guayara.p2")}</p>
                <p>{t("chapters.guayara.p3")}</p>
              </Prose>
              <aside className="reveal rounded-2xl border-l-4 border-orange-light bg-white/5 p-6">
                <Flame className="size-7 text-orange-light" aria-hidden="true" />
                <p className="font-subtitle mt-3 text-pretty text-xl text-white">{t("chapters.guayara.memorial")}</p>
                {!hidden.muro ? (
                  <StoryLink tone="dark" href={getMuroRoutePath("MBS13")}>{t("chapters.guayara.routeLink")}</StoryLink>
                ) : null}
              </aside>
            </div>
          </Chapter>

          {/* 3. Dark years */}
          <Chapter id="anos-oscuros" className="bg-(--history-night) text-white">
            <ChapterHeader tone="dark" date={t("chapters.dark.date")} title={t("chapters.dark.title")} />
            <div className="mt-8 grid gap-4 lg:grid-cols-3">
              <DarkCard icon={Moon} title={t("chapters.dark.violence.title")}>
                <p>{t("chapters.dark.violence.body")}</p>
              </DarkCard>
              <DarkCard icon={Trash2} title={t("chapters.dark.trash.title")}>
                <p>{t("chapters.dark.trash.body")}</p>
              </DarkCard>
              <DarkCard icon={Car} title={t("chapters.dark.road.title")}>
                <p>{t("chapters.dark.road.body")}</p>
                <p className="flex gap-2 rounded-xl bg-white/10 p-3 text-white">
                  <ShieldCheck className="mt-0.5 size-5 shrink-0 text-orange-light" aria-hidden="true" />
                  <span>{t("chapters.dark.road.fix")}</span>
                </p>
              </DarkCard>
            </div>
          </Chapter>

          {/* 4. Opening the wall (2024) */}
          <Chapter id="la-apertura" className="bg-linear-to-b from-(--history-night) to-(--history-dusk) text-white">
            <ChapterHeader tone="dark" date={t("chapters.opening.date")} title={t("chapters.opening.title")} />
            <div className="mt-8 grid gap-8 md:grid-cols-2 md:items-start">
              <Prose tone="dark">
                <p>{t("chapters.opening.p1")}</p>
              </Prose>
              <div className="reveal">
                <h3 className="font-title text-2xl text-white">{t("chapters.opening.workTitle")}</h3>
                <ul className="mt-4 space-y-3">
                  {(
                    [
                      ["inspect", ScanSearch],
                      ["loose", Pickaxe],
                      ["bolts", Wrench],
                      ["trails", Footprints],
                      ["trash", Trash2],
                    ] as const
                  ).map(([key, Icon]) => (
                    <li key={key} className="flex gap-3 text-pretty text-white/85">
                      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-orange text-white">
                        <Icon className="size-4" />
                      </span>
                      <span className="pt-1">{t(`chapters.opening.work.${key}`)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Names of the routes */}
            <div className="mt-16">
              <h3 className="font-title reveal text-3xl text-white">{t("chapters.opening.routesTitle")}</h3>
              <p className="reveal mt-2 max-w-2xl text-pretty text-white/80">{t("chapters.opening.routesIntro")}</p>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {ROUTES.map(({ key, id }) => {
                  const name = tRoute(`${id}.routeName`)
                  return (
                    <li key={key} className="reveal flex flex-col rounded-2xl bg-white/10 p-5">
                      <p className="font-title text-xl text-orange-light">{name}</p>
                      <p className="mt-2 grow text-pretty text-sm leading-relaxed text-white/85">
                        {t(`chapters.opening.routes.${key}`)}
                      </p>
                      {!hidden.muro ? (
                        <Link
                          href={getMuroRoutePath(id)}
                          aria-label={t("chapters.opening.routeLink", { name })}
                          className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-white underline-offset-4 hover:underline"
                        >
                          {t("chapters.opening.routeLinkShort")}
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </Link>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </div>

            {/* The opening festival */}
            <div className="mt-16 grid gap-8 lg:grid-cols-2 lg:items-center">
              <Photo name="wallGroup" sizes="(min-width: 1024px) 40vw, 90vw" className="reveal aspect-[4/3]" />
              <div className="reveal">
                <p className="text-sm font-semibold uppercase tracking-widest text-orange-light">{t("chapters.opening.festival.date")}</p>
                <h3 className="font-title mt-2 text-3xl text-white md:text-4xl">{t("chapters.opening.festival.title")}</h3>
                <p className="mt-4 text-pretty text-lg leading-relaxed text-white/85">{t("chapters.opening.festival.body")}</p>
                <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {FLASH_STATS.map(({ key, value }) => (
                    <Stat key={key} tone="dark" value={value} label={t(`chapters.opening.stats.${key}`)} />
                  ))}
                </dl>
              </div>
            </div>

            {/* How camping began */}
            <div className="reveal mt-12 grid items-center gap-6 rounded-3xl bg-white/5 p-4 ring-1 ring-white/10 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:p-6">
              <Photo name="tentsTwo" sizes="(min-width: 640px) 32vw, 90vw" className="aspect-[4/3]" />
              <div>
                <Tent className="size-7 text-orange-light" aria-hidden="true" />
                <h3 className="font-title mt-2 text-2xl text-white">{t("chapters.opening.camping.title")}</h3>
                <p className="mt-2 text-pretty text-lg leading-relaxed text-white/85">{t("chapters.opening.camping.body")}</p>
              </div>
            </div>
          </Chapter>

          {/* 5. Bendito Sea: the turning point, where the page goes from dark to light */}
          <li id="bendito-sea" className="relative scroll-mt-32">
            <div className="bg-(--history-dusk) pt-20 text-white lg:pt-28">
              <ChapterBody>
                <ChapterHeader tone="dark" date={t("chapters.blessed.date")} title={t("chapters.blessed.title")} />
                <blockquote className="font-subtitle reveal mt-8 max-w-3xl text-pretty text-2xl leading-snug text-white/90 md:text-3xl">
                  {t("chapters.blessed.quote")}
                </blockquote>
              </ChapterBody>
            </div>
            <div aria-hidden="true" className="h-40 bg-linear-to-b from-(--history-dusk) to-background md:h-56" />
            <div className="pb-20 lg:pb-28">
              <ChapterBody>
                <div className="grid gap-8 md:grid-cols-2 md:items-center">
                  <div>
                    <Prose tone="light">
                      <p>{t("chapters.blessed.p1")}</p>
                      <p>{t("chapters.blessed.p2")}</p>
                    </Prose>
                    <p className="font-title reveal mt-6 text-balance text-3xl text-forest md:text-4xl">{t("chapters.blessed.p3")}</p>
                  </div>
                  {PENDING_PHOTOS.before && PENDING_PHOTOS.after ? (
                    <div className="reveal">
                      <BeforeAfter
                        before={<SitePhoto name={PENDING_PHOTOS.before} sizes="(min-width: 768px) 40vw, 90vw" />}
                        after={<SitePhoto name={PENDING_PHOTOS.after} sizes="(min-width: 768px) 40vw, 90vw" />}
                        labels={{
                          before: t("chapters.blessed.before"),
                          after: t("chapters.blessed.after"),
                          compare: t("chapters.blessed.compare"),
                        }}
                      />
                    </div>
                  ) : (
                    <div className="reveal grid grid-cols-2 gap-3">
                      <PhotoSlot
                        tone="light"
                        photo={PENDING_PHOTOS.before}
                        label={`${t("chapters.blessed.before")}. ${pending(t("chapters.blessed.photos.before"))}`}
                        sizes="(min-width: 768px) 20vw, 45vw"
                        className="aspect-[3/4]"
                      />
                      <PhotoSlot
                        tone="light"
                        photo={PENDING_PHOTOS.after}
                        label={`${t("chapters.blessed.after")}. ${pending(t("chapters.blessed.photos.after"))}`}
                        sizes="(min-width: 768px) 20vw, 45vw"
                        className="aspect-[3/4]"
                      />
                    </div>
                  )}
                </div>
              </ChapterBody>
            </div>
          </li>

          {/* 6. The boulder park (2025) */}
          <Chapter id="el-boulder" className="bg-beige">
            <ChapterHeader tone="light" date={t("chapters.boulder.date")} title={t("chapters.boulder.title")} />
            <p className="reveal mt-3 font-semibold text-orange-dark">{t("chapters.boulder.festival")}</p>
            <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:items-start">
              <div>
                <Prose tone="light">
                  <p>{t("chapters.boulder.p1")}</p>
                  <p>{t("chapters.boulder.p2")}</p>
                  <p>{t("chapters.boulder.p3")}</p>
                </Prose>
                <dl className="reveal mt-8 grid grid-cols-3 gap-4">
                  <Stat tone="light" value="12" label={t("chapters.boulder.stats.blocks")} />
                  <Stat tone="light" value="2–4 m" label={t("chapters.boulder.stats.height")} />
                  <Stat tone="light" value={t("chapters.boulder.stats.firstValue")} label={t("chapters.boulder.stats.first")} />
                </dl>
                {!hidden.boulder ? <StoryLink tone="light" href="/boulder">{t("chapters.boulder.link")}</StoryLink> : null}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Photo name="boulderFestival" sizes="(min-width: 1024px) 40vw, 90vw" className="reveal col-span-2 aspect-[16/10]" />
                <Photo name="boulderPeople" sizes="(min-width: 1024px) 20vw, 45vw" className="reveal aspect-square" />
                <Photo name="boulderSpotters" sizes="(min-width: 1024px) 20vw, 45vw" className="reveal aspect-square" />
              </div>
            </div>
          </Chapter>

          {/* 7. A place to stay */}
          <Chapter id="quedarse">
            <ChapterHeader tone="light" date={t("chapters.stay.date")} title={t("chapters.stay.title")} />
            <Prose tone="light" className="mt-8 max-w-3xl">
              <p>{t("chapters.stay.p1")}</p>
            </Prose>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              <Photo name="tentBlue" sizes="(min-width: 640px) 28vw, 90vw" className="reveal aspect-[4/5]" />
              <Photo name="campMeadowMist" sizes="(min-width: 640px) 28vw, 90vw" className="reveal aspect-[4/5]" />
              <Photo name="stoneSteps" sizes="(min-width: 640px) 28vw, 90vw" className="reveal aspect-[4/5]" />
            </div>
          </Chapter>

          {/* 8. One park: El Higuerón (2026) */}
          <Chapter id="el-parque" className="bg-beige">
            <ChapterHeader tone="light" date={t("chapters.park.date")} title={t("chapters.park.title")} />
            <Prose tone="light" className="mt-8 max-w-3xl">
              <p>{t("chapters.park.p1")}</p>
              <p>{t("chapters.park.p2")}</p>
            </Prose>

            <div className="mt-12 grid gap-8 rounded-3xl bg-background p-4 shadow-sm sm:p-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center">
              <div className="grid grid-cols-2 items-center gap-4">
                <Photo name="higueronLeaf" sizes="(min-width: 768px) 18vw, 42vw" className="reveal aspect-[3/4]" />
                <div className="reveal flex justify-center rounded-2xl bg-white p-4">
                  <SiteLogo season={season} alt="" className="h-auto w-full max-w-40" />
                </div>
              </div>
              <div className="reveal">
                <h3 className="font-title text-3xl text-forest">{t("chapters.park.nameTitle")}</h3>
                <div className="mt-4 space-y-4 text-pretty text-lg leading-relaxed text-foreground/85">
                  <p>{t.rich("chapters.park.name1", italic)}</p>
                  <p>{t("chapters.park.name2")}</p>
                </div>
                {!hidden.logo ? <StoryLink tone="light" href="/nuestro-logo">{t("chapters.park.logoLink")}</StoryLink> : null}
              </div>
            </div>
          </Chapter>
        </ol>
      </div>

      {!hidden.visita ? (
        <section className="bg-forest py-16 lg:py-20">
          <div className="container mx-auto max-w-3xl px-4 text-center lg:px-8">
            <h2 className="mb-4 text-3xl text-white md:text-4xl">{t("cta.title")}</h2>
            <p className="font-subtitle mx-auto mb-8 text-lg text-white/85">{t("cta.subtitle")}</p>
            <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
              <Link href="/visita">{t("cta.button")}</Link>
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  )
}

/** One chapter of the list: full-width background, content in the column next to the line. */
function Chapter({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <li id={id} className={cn("relative scroll-mt-32 py-20 lg:py-28", className)}>
      <ChapterBody>{children}</ChapterBody>
    </li>
  )
}

/** The column of a chapter. The left padding leaves room for the line and the dots. */
function ChapterBody({ children }: { children: ReactNode }) {
  return (
    <div className="relative z-10 mx-auto max-w-5xl px-4 lg:px-8">
      <div className="pl-12 md:pl-16">{children}</div>
    </div>
  )
}

function ChapterHeader({ date, title, tone }: { date: string; title: string; tone: Tone }) {
  return (
    <header className="reveal relative">
      {/* On the line (the column's left padding, see ChapterBody) */}
      <span
        aria-hidden="true"
        className="timeline-dot absolute -left-12 top-0.5 size-5 rounded-full border-4 border-background bg-orange md:-left-16"
      />
      <p className={cn("text-sm font-semibold uppercase tracking-widest", tone === "dark" ? "text-orange-light" : "text-orange-dark")}>
        {date}
      </p>
      <h2 className={cn("mt-2 text-balance text-4xl md:text-5xl", tone === "dark" ? "text-white" : "text-forest")}>{title}</h2>
    </header>
  )
}

function Prose({ tone, className, children }: { tone: Tone; className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "reveal space-y-4 text-pretty text-lg leading-relaxed",
        tone === "dark" ? "text-white/85" : "text-foreground/85",
        className,
      )}
    >
      {children}
    </div>
  )
}

function DarkCard({ icon: Icon, title, children }: { icon: typeof Moon; title: string; children: ReactNode }) {
  return (
    <article className="reveal rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
      <Icon className="size-7 text-orange-light" aria-hidden="true" />
      <h3 className="font-title mt-3 text-2xl text-white">{title}</h3>
      <div className="mt-3 space-y-3 text-pretty leading-relaxed text-white/80">{children}</div>
    </article>
  )
}

function Stat({ value, label, tone }: { value: string; label: string; tone: Tone }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className={cn("text-sm", tone === "dark" ? "text-white/75" : "text-muted-foreground")}>{label}</dt>
      <dd className={cn("text-3xl font-bold md:text-4xl", tone === "dark" ? "text-orange-light" : "text-forest")}>{value}</dd>
    </div>
  )
}

function StoryLink({ href, tone, children }: { href: string; tone: Tone; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "mt-5 inline-flex items-center gap-1 font-semibold underline-offset-4 hover:underline",
        tone === "dark" ? "text-orange-light" : "text-orange-dark",
      )}
    >
      {children}
      <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  )
}

function Photo({ name, sizes, className }: { name: PhotoName; sizes: string; className?: string }) {
  return (
    <div className={cn("relative overflow-clip rounded-2xl", className)}>
      <SitePhoto name={name} sizes={sizes} />
    </div>
  )
}

/** A photo, or the labelled space it will fill (PENDING_PHOTOS). */
function PhotoSlot({
  photo,
  label,
  sizes,
  tone,
  className,
}: {
  photo: PhotoName | null
  label: string
  sizes: string
  tone: Tone
  className?: string
}) {
  if (photo) return <Photo name={photo} sizes={sizes} className={className} />
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-4 text-center text-sm",
        tone === "dark" ? "border-white/25 bg-white/5 text-white/70" : "border-forest/25 bg-beige/50 text-muted-foreground",
        className,
      )}
    >
      <ImageIcon className={cn("size-8", tone === "dark" ? "text-white/40" : "text-forest/40")} aria-hidden="true" />
      {label}
    </div>
  )
}
