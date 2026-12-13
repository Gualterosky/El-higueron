import Image from "next/image"
import { ArrowLeft, CircleDot, AlertTriangle, MessageSquare } from "lucide-react"
import { BoulderProblemTabs } from "@/components/boulder/boulder-problem-tabs"
import { GradeBadge } from "@/components/grades/grade-badge"
import { NumberStrip } from "@/components/guide/number-strip"
import { TechSheet } from "@/components/guide/tech-sheet"
import { hardestLevel } from "@/lib/grades"
import { BoulderBlockPublications } from "@/components/boulder/boulder-block-publications"
import { BoulderPostForm } from "@/components/boulder/boulder-post-form"
import { BoulderRecommendations } from "@/components/boulder/boulder-recommendations"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"
import { BOULDERS, getBoulder, type BoulderMeta } from "@/lib/boulder/boulders"

type Props = {
  boulderId: BoulderMeta["id"]
  locale: string
}

export async function BoulderPageLayout({ boulderId, locale }: Props) {
  setRequestLocale(locale)
  const boulder = getBoulder(boulderId)
  if (!boulder) return null

  const t = await getTranslations("BoulderRoute")
  const boulderName = t(`${boulderId}.name`)
  const description = t(`${boulderId}.description`)
  const tips = t.raw(`${boulderId}.tips`) as string[]
  const problems = t.raw(`${boulderId}.problems`) as { name: string; description: string }[]

  const maxLevel = boulder.problems.reduce((max, p) => {
    const num = parseInt(p.level.replace("V", ""), 10)
    const maxNum = parseInt(max.replace("V", ""), 10)
    return num > maxNum ? p.level : max
  }, "V0")

  const grades = boulder.problems.map((problem) => problem.level)
  const stripItems = BOULDERS.map((item) => ({
    id: item.id,
    number: item.number,
    href: `/boulder/${item.id}`,
    name: t(`${item.id}.name`),
    level: hardestLevel(item.problems.map((problem) => problem.level)),
  }))

  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="relative flex min-h-[50vh] items-center justify-center overflow-clip">
        <div className="absolute inset-0 z-0">
          <Image
            src={boulder.image}
            alt={`${boulderName} - Zona de Boulder El Higuerón`}
            fill
            sizes="100vw"
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-forest/35 bg-gradient-to-b from-black/5 via-black/30 to-transparent" />
        </div>

        <div className="container relative z-10 mx-auto px-4 text-center text-shadow-lg lg:px-8">
          <div className="mb-4 inline-flex items-center justify-center rounded-full bg-orange px-4 py-2 text-shadow-none">
            <span className="text-sm font-bold text-white">{maxLevel}</span>
          </div>
          <h1 className="mb-4 text-4xl text-white md:text-5xl lg:text-6xl">
            {boulderName}
          </h1>
          <p className="font-subtitle mx-auto max-w-2xl text-lg text-white/90 md:text-xl">
            {t("hero.subtitle", { n: boulder.number, total: 4 })}
          </p>
        </div>
      </section>

      {/* Breadcrumb */}
      <section className="border-b bg-beige py-4">
        <div className="container mx-auto px-4 lg:px-8">
          <Link
            href="/boulder"
            className="inline-flex items-center gap-2 text-sm font-medium text-forest transition-colors hover:text-forest/80"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("back")}
          </Link>
        </div>
      </section>

      {/* Tech sheet + photo */}
      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-16">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {t("hero.subtitle", { n: boulder.number, total: BOULDERS.length })}
              </p>
              <div className="mt-4 flex items-end gap-4">
                <span aria-hidden="true" className="font-title text-8xl leading-[0.8] text-orange-dark">
                  {boulder.number}
                </span>
                <h2 className="font-title text-4xl leading-none text-forest md:text-5xl">{boulderName}</h2>
              </div>
              <GradeBadge grade={maxLevel} level={hardestLevel(grades)} showName className="mt-6 px-3.5 py-1 text-base" />
              <TechSheet
                className="mt-8"
                items={[
                  { label: t("labels.nivel"), value: maxLevel },
                  { label: t("labels.problemas"), value: String(boulder.problems.length) },
                ]}
              />

              <h3 className="mb-3 mt-10 text-xl font-semibold text-foreground">{t("descriptionTitle")}</h3>
              <p className="leading-relaxed text-muted-foreground">{description}</p>

              <div className="mt-8 rounded-xl bg-beige p-6">
                <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground">
                  <AlertTriangle aria-hidden="true" className="h-5 w-5 text-orange-dark" />
                  {t("tipsTitle")}
                </h3>
                <ul className="space-y-2">
                  {tips.map((tip) => (
                    <li key={tip} className="flex items-start gap-2 text-muted-foreground">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-forest" />
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="relative mx-auto aspect-[3/4] w-full max-w-md overflow-hidden rounded-2xl lg:max-w-none">
              <Image
                src={boulder.image}
                alt={boulderName}
                fill
                sizes="(min-width: 1024px) 28rem, 100vw"
                className="object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Problems: one tab each */}
      <section className="bg-beige py-16 lg:py-24">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="mb-10">
            <div className="mb-3 flex items-center gap-2">
              <CircleDot aria-hidden="true" className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t("problemsEyebrow")}
              </span>
            </div>
            <h2 className="text-3xl font-bold text-foreground md:text-4xl">{t("problemsTitle")}</h2>
          </div>
          <BoulderProblemTabs
            label={t("problemsTitle")}
            problems={boulder.problems.map((problem, index) => ({
              id: problem.id,
              number: problem.number,
              name: problems[index]?.name ?? problem.id,
              grade: problem.level,
              description: problems[index]?.description ?? "",
              image: problem.image,
            }))}
          />
        </div>
      </section>
      {/* Community posts */}
      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="mb-12 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <MessageSquare className="h-5 w-5 text-forest" />
              <span className="text-sm font-medium uppercase tracking-wider text-forest">
                {t("communityEyebrow")}
              </span>
            </div>
            <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
              {t("communityTitle")}
            </h2>
          </div>

          <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <BoulderBlockPublications boulderId={boulderId} locale={locale} />
              <BoulderRecommendations currentBoulderId={boulderId} locale={locale} />
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <h3 className="mb-6 text-lg font-semibold text-foreground">
                {t("sessionTitle")}
              </h3>
              <BoulderPostForm />
            </div>
          </div>
        </div>
      </section>

      {/* The four blocks */}
      <section className="border-t bg-beige py-12">
        <div className="container mx-auto px-4 lg:px-8">
          <NumberStrip
            items={stripItems}
            currentId={boulderId}
            label={t("strip.label")}
            prevLabel={t("prev")}
            nextLabel={t("next")}
          />
          <div className="mt-8 text-center">
            <Button asChild className="bg-orange text-white hover:bg-orange-dark">
              <Link href="/boulder">{t("allBoulders")}</Link>
            </Button>
          </div>
        </div>
      </section>
      {/* CTA */}
      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4 text-center lg:px-8">
          <h2 className="mb-4 text-2xl font-bold text-foreground md:text-3xl">
            {t("cta.title")}
          </h2>
          <p className="mx-auto mb-8 max-w-xl text-muted-foreground">
            {t("cta.subtitle")}
          </p>
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button asChild size="lg" className="bg-orange text-white hover:bg-orange-dark">
              <Link href="/equipos">{t("cta.equipos")}</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-forest text-forest hover:bg-forest hover:text-white"
            >
              <Link href="/visita">{t("cta.visita")}</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
