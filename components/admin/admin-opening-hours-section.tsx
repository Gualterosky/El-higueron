"use client"

import { useState, type FormEvent } from "react"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { setOpeningHoursAction } from "@/lib/site-settings/actions"
import { formatTime, isOpeningHours, type OpeningHours } from "@/lib/site-settings/types"

type Day = keyof OpeningHours
type Edge = "open" | "close"

const DAYS: Day[] = ["weekdays", "weekends"]
const EDGES: Edge[] = ["open", "close"]

/** Park opening hours: the public pages (reservas, visita) and the chatbot read them. */
export function AdminOpeningHoursSection({ initialHours }: { initialHours: OpeningHours }) {
  const t = useTranslations("Panel.content.hours")
  const locale = useLocale()
  const router = useRouter()
  const [hours, setHours] = useState(initialHours)
  const [saved, setSaved] = useState(initialHours)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<"saved" | "invalid_hours" | "unauthorized" | "failed" | null>(null)

  const unchanged = JSON.stringify(hours) === JSON.stringify(saved)

  function change(day: Day, edge: Edge, value: string) {
    setHours((previous) => ({ ...previous, [day]: { ...previous[day], [edge]: value } }))
    setStatus(null)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus(null)
    if (!isOpeningHours(hours)) {
      setStatus("invalid_hours")
      return
    }
    setSaving(true)
    try {
      const result = await setOpeningHoursAction(hours)
      if (!result.ok) {
        setStatus(result.error)
        return
      }
      setSaved(result.hours)
      setHours(result.hours)
      setStatus("saved")
      router.refresh()
    } catch {
      setStatus("failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-lg font-medium text-forest">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-border/60 p-4 sm:p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          {DAYS.map((day) => (
            <fieldset key={day} className="space-y-3">
              <legend className="text-sm font-medium">{t(`days.${day}`)}</legend>
              <div className="grid grid-cols-2 gap-3">
                {EDGES.map((edge) => (
                  <div key={edge} className="space-y-1.5">
                    <Label htmlFor={`hours-${day}-${edge}`} className="text-xs text-muted-foreground">
                      {t(edge)}
                    </Label>
                    <Input
                      id={`hours-${day}-${edge}`}
                      type="time"
                      step={300}
                      required
                      value={hours[day][edge]}
                      onChange={(event) => change(day, edge, event.target.value)}
                      disabled={saving}
                    />
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {t("current", {
            weekdays: `${formatTime(saved.weekdays.open, locale)} – ${formatTime(saved.weekdays.close, locale)}`,
            weekends: `${formatTime(saved.weekends.open, locale)} – ${formatTime(saved.weekends.close, locale)}`,
          })}
        </p>
        <Button type="submit" disabled={saving || unchanged}>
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
