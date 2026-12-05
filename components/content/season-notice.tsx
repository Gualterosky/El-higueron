import { Check, TriangleAlert } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { SiteLogo } from "@/components/site-logo"
import { getSiteSettings } from "@/lib/site-settings"
import { cn } from "@/lib/utils"

/** Background of each season: yellow for the dry season, green for the rainy one. */
export const SEASON_BACKGROUND = { verano: "bg-[#fff0c9]", invierno: "bg-[#dfeadb]" } as const

/**
 * Short notice of the season chosen in the panel, with its logo (system_architecture.md,
 * sections 7 and 26.10). What suits the season is shown in green with a check; what is harder,
 * in orange with a warning (26.13). It guides, it does not promise the weather.
 */
export async function SeasonNotice({ className }: { className?: string }) {
  const [t, { season, hiddenSections }] = await Promise.all([getTranslations("Season"), getSiteSettings()])

  return (
    <aside aria-label={t("notice.label")} className={cn(SEASON_BACKGROUND[season], className)}>
      <div className="container mx-auto flex flex-col gap-5 px-4 py-7 sm:flex-row sm:items-center sm:gap-8 lg:px-8">
        <SiteLogo season={season} alt={t(`logoAlt.${season}`)} className="h-20 w-auto shrink-0 sm:h-28" />
        <div className="min-w-0 flex-1">
          <p className="font-title text-2xl text-forest md:text-3xl">{t(`notice.${season}.title`)}</p>

          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            <li className="flex items-start gap-3 rounded-xl border-l-4 border-forest bg-white px-4 py-3 shadow-sm">
              <span aria-hidden="true" className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-forest text-white">
                <Check className="size-4" strokeWidth={3} />
              </span>
              <p className="text-pretty text-foreground">
                <strong className="font-semibold text-forest">{t("notice.goodLabel")}</strong>{" "}
                {t(`notice.${season}.good`)}
              </p>
            </li>
            <li className="flex items-start gap-3 rounded-xl border-l-4 border-orange-dark bg-[#fbe6d6] px-4 py-3">
              <span aria-hidden="true" className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-orange text-white">
                <TriangleAlert className="size-4" strokeWidth={2.5} />
              </span>
              <p className="text-pretty text-foreground/85">
                <strong className="font-semibold text-orange-dark">{t(`notice.${season}.hardLabel`)}:</strong>{" "}
                {t(`notice.${season}.hard`)}
              </p>
            </li>
          </ul>

          <p className="mt-3 text-sm text-foreground/75">
            {t("weatherWarning")}
            {!hiddenSections.logo ? (
              <>
                {" "}
                <Link href="/nuestro-logo" className="font-semibold text-forest underline underline-offset-2">
                  {t("notice.link")}
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </div>
    </aside>
  )
}
