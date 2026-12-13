import { Mountain } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { TheCragLink } from "@/components/thecrag/thecrag-link"
import { getTheCragAreaUrl, type TheCragArea } from "@/lib/thecrag"
import { cn } from "@/lib/utils"

type Props = {
  area: TheCragArea
  locale: string
  /** Background that stands out from the section it sits in (bg-white on beige, bg-beige on white). */
  className?: string
}

/** "Find us on theCrag" box with the link to the whole area: under the route list of /muro
 *  and under the block list of /boulder (section 17.0). */
export async function TheCragAreaBanner({ area, locale, className }: Props) {
  const t = await getTranslations({ locale, namespace: "TheCrag" })
  return (
    <div
      className={cn(
        "reveal mx-auto mt-12 flex max-w-3xl flex-col items-center gap-5 rounded-2xl border border-border p-6 text-center sm:flex-row sm:text-left",
        className,
      )}
    >
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-forest">
        <Mountain className="h-7 w-7 text-white" aria-hidden="true" />
      </div>
      <div className="flex-1">
        <h3 className="text-lg font-semibold text-foreground">{t("area.title")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t(`area.${area}Text`)}</p>
      </div>
      <TheCragLink
        href={getTheCragAreaUrl(area, locale)}
        label={t(`area.${area}Button`)}
        newTabLabel={t("newTab")}
        className="shrink-0"
      />
    </div>
  )
}
