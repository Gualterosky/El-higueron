import { ImageIcon } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { assertSectionVisible } from "@/lib/site-settings"
import { SitePhoto } from "@/components/media/site-photo"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import type { PhotoName } from "@/lib/media/photos"
import { cn } from "@/lib/utils"

type Props = {
  params: Promise<{ locale: string }>
}

/**
 * Moments of the timeline, oldest first. Without a description or a photo the space stays
 * empty on purpose: it is filled when the history is confirmed (system_architecture.md, 26.10
 * and 29: how to add a moment).
 */
const MOMENTS: { key: "origins" | "flash" | "boulder"; photo: PhotoName | null; hasText: boolean }[] = [
  { key: "origins", photo: null, hasText: false },
  { key: "flash", photo: "wallGroup", hasText: true },
  { key: "boulder", photo: null, hasText: true },
]

export default async function HistoriaPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  // Draft: hidden until the admin turns it on in Panel > Contenido > Secciones del sitio.
  await assertSectionVisible("historia", locale)
  const t = await getTranslations("Historia")

  return (
    <div className="flex flex-col">
      <section className="relative flex min-h-[50vh] items-center justify-center overflow-clip pb-(--silhouette-height) [--silhouette-height:clamp(56px,9vw,130px)]">
        <div className="absolute inset-0 z-0">
          <SitePhoto name="mountainCloudy" sizes="100vw" priority />
          <div className="absolute inset-0 bg-forest/35 bg-gradient-to-b from-black/5 via-black/30 to-transparent" />
          <MountainSilhouette variant="hero" />
        </div>

        <div className="container relative z-10 mx-auto px-4 text-center text-shadow-lg lg:px-8">
          <h1 className="animate-fade-in-up mb-4 text-5xl text-white md:text-6xl lg:text-7xl">{t("hero.title")}</h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mx-auto max-w-2xl text-lg text-white/90 md:text-xl">
            {t("hero.subtitle")}
          </p>
        </div>
      </section>

      {/* Timeline: a line down the middle, moments to each side (one column on phones). While
          scrolling, the line fills and each dot lights up (.timeline* in globals.css, section 29). */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 lg:px-8">
          <ol className="timeline relative mx-auto max-w-5xl before:absolute before:bottom-0 before:left-[9px] before:top-0 before:border-l-[3px] before:border-forest/25 md:before:left-1/2 md:before:-translate-x-1/2">
            {MOMENTS.map(({ key, photo, hasText }, index) => (
              <li
                key={key}
                className="reveal relative z-10 mb-14 grid items-center gap-4 pl-10 last:mb-0 md:grid-cols-2 md:gap-20 md:pl-0"
              >
                <span
                  aria-hidden="true"
                  className="timeline-dot absolute left-0 top-4 size-5 rounded-full border-4 border-background bg-orange md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2"
                />
                <div className={cn(index % 2 === 1 && "md:order-2")}>
                  <p className="font-semibold text-orange-dark">{t(`timeline.${key}.date`)}</p>
                  <h2 className="mt-1 text-3xl text-forest">{t(`timeline.${key}.title`)}</h2>
                  {hasText ? (
                    <p className="mt-3 text-pretty text-muted-foreground">{t(`timeline.${key}.description`)}</p>
                  ) : (
                    <div className="mt-3 h-20 rounded-xl border-2 border-dashed border-forest/20" aria-hidden="true" />
                  )}
                </div>
                <div className="relative aspect-[4/3] overflow-clip rounded-2xl">
                  {photo ? (
                    <SitePhoto name={photo} sizes="(min-width: 768px) 40vw, 90vw" />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 border-2 border-dashed border-forest/25 bg-beige/50 text-center text-sm text-muted-foreground">
                      <ImageIcon className="size-8 text-forest/40" aria-hidden="true" />
                      {t("timeline.photoPending")}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-beige py-16 lg:py-20">
        <div className="container mx-auto max-w-3xl px-4 text-center lg:px-8">
          <h2 className="mb-4 text-3xl text-forest md:text-4xl">{t("cta.title")}</h2>
          <p className="font-subtitle mb-8 text-lg text-muted-foreground">{t("cta.subtitle")}</p>
          <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
            <Link href="/visita">{t("cta.button")}</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
