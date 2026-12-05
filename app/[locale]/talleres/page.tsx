import type { Metadata } from "next"
import { ImageIcon, MessageCircle } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Button } from "@/components/ui/button"
import { DraftBanner } from "@/components/content/draft-banner"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { assertSectionVisible, getHiddenSections } from "@/lib/site-settings"
import { whatsappUrl } from "@/lib/legal-info"

type Props = {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  // Hidden page: do not give away its title.
  if ((await getHiddenSections()).talleres) return {}
  const t = await getTranslations({ locale, namespace: "Talleres" })
  return { title: t("meta.title"), description: t("meta.description") }
}

/** Placeholder cards until the workshops are defined. No workshop is made up. */
const SLOTS = [1, 2, 3] as const
const DETAILS = ["price", "duration", "spots"] as const

/** Draft of the workshops page, hidden from the panel (system_architecture.md, section 26.10). */
export default async function TalleresPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("talleres", locale)
  const t = await getTranslations("Talleres")

  return (
    <div className="flex flex-col">
      <DraftBanner>{t("draft")}</DraftBanner>

      <section className="bg-forest pb-16 pt-20 lg:pb-20 lg:pt-28">
        <div className="container mx-auto max-w-6xl px-4 lg:px-8">
          <h1 className="animate-fade-in-up text-balance text-5xl text-white md:text-7xl">{t("hero.title")}</h1>
          <p className="font-subtitle animate-fade-in-up animation-delay-100 mt-5 max-w-2xl text-pretty text-lg text-white/90">
            {t("hero.subtitle")}
          </p>
        </div>
      </section>

      <section className="bg-beige py-16 lg:py-20">
        <div className="container mx-auto grid max-w-6xl gap-6 px-4 md:grid-cols-2 lg:grid-cols-3 lg:px-8">
          {SLOTS.map((slot) => (
            <article key={slot} className="reveal flex flex-col overflow-clip rounded-2xl bg-white">
              <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 border-b-2 border-dashed border-forest/20 bg-beige/50 text-sm text-muted-foreground">
                <ImageIcon className="size-8 text-forest/40" aria-hidden="true" />
                {t("card.photo")}
              </div>
              <div className="flex flex-1 flex-col p-6">
                <h2 className="text-2xl text-forest">{t("card.name", { number: slot })}</h2>
                <p className="mt-1 text-muted-foreground">{t("card.summary")}</p>
                <dl className="mb-6 mt-4">
                  {DETAILS.map((detail) => (
                    <div key={detail} className="flex justify-between gap-3 border-t border-border py-2 text-sm">
                      <dt className="text-muted-foreground">{t(`card.${detail}`)}</dt>
                      <dd className="font-medium text-orange-dark">{t("card.pending")}</dd>
                    </div>
                  ))}
                </dl>
                <Button asChild className="mt-auto bg-forest text-white hover:bg-forest/90">
                  <a href={whatsappUrl(t("card.prefill"))} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="size-4" aria-hidden="true" />
                    {t("card.ask")}
                  </a>
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="bg-beige">
        <MountainSilhouette variant="footer" />
      </div>
    </div>
  )
}
