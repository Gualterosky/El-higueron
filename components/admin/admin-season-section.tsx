"use client"

import { useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"
import { SiteLogo } from "@/components/site-logo"
import { Button } from "@/components/ui/button"
import { useRouter } from "@/i18n/navigation"
import { runAction } from "@/lib/client/run-action"
import { setSeasonAction } from "@/lib/site-settings/actions"
import { SEASONS, type Season } from "@/lib/site-settings/types"
import { cn } from "@/lib/utils"

export function AdminSeasonSection({ initialSeason }: { initialSeason: Season }) {
  const t = useTranslations("Panel.content.season")
  const router = useRouter()
  const [selected, setSelected] = useState<Season>(initialSeason)
  const [saved, setSaved] = useState<Season>(initialSeason)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<"saved" | "unauthorized" | "failed" | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus(null)
    setSaving(true)
    const result = await runAction(() => setSeasonAction(selected))
    setSaving(false)
    if (!result.ok) {
      setStatus(result.error === "unauthorized" ? "unauthorized" : "failed")
      return
    }
    setSaved(result.season)
    setStatus("saved")
    router.refresh()
  }

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-lg font-medium text-forest">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-border/60 p-4 sm:p-5">
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          <legend className="sr-only">{t("title")}</legend>
          {SEASONS.map((season) => (
            <label
              key={season}
              className={cn(
                "flex cursor-pointer gap-4 rounded-xl border p-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-orange",
                selected === season ? "border-forest bg-beige/40" : "border-border/60",
              )}
            >
              <SiteLogo season={season} alt="" className="h-20 w-auto shrink-0" />
              <span className="min-w-0 space-y-1">
                <span className="flex items-center gap-2 font-medium text-forest">
                  <input
                    type="radio"
                    name="season"
                    value={season}
                    checked={selected === season}
                    onChange={() => {
                      setSelected(season)
                      setStatus(null)
                    }}
                    className="h-4 w-4 shrink-0 accent-forest"
                  />
                  {t(`options.${season}.name`)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t(`options.${season}.good`)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t(`options.${season}.bad`)}
                </span>
                {saved === season ? (
                  <span className="block text-xs font-medium text-forest">{t("current")}</span>
                ) : null}
              </span>
            </label>
          ))}
        </fieldset>
        <Button type="submit" disabled={saving || selected === saved}>
          {saving ? t("saving") : t("save")}
        </Button>
        {status ? (
          <p
            role={status === "saved" ? "status" : "alert"}
            className={status === "saved" ? "text-sm text-forest" : "text-sm text-destructive"}
          >
            {t(status)}
          </p>
        ) : null}
      </form>
    </section>
  )
}
