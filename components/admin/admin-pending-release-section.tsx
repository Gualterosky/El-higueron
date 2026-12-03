"use client"

import { useState, useTransition, type FormEvent } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { runAction } from "@/lib/client/run-action"
import { PENDING_HOURS_OPTIONS } from "@/lib/reservas/types"
import { setPendingReservationHoursAction } from "@/lib/site-settings/actions"

/** How long a camping request can wait before its places are released. */
export function AdminPendingReleaseSection({ initialHours }: { initialHours: number | null }) {
  const t = useTranslations("Panel.content.pendingRelease")
  const [value, setValue] = useState(initialHours === null ? "" : String(initialHours))
  const [saved, setSaved] = useState(value)
  const [message, setMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const hours = value === "" ? null : Number(value)
    if (hours !== null && !window.confirm(t("confirm"))) return
    setMessage(null)
    startTransition(async () => {
      const result = await runAction(() => setPendingReservationHoursAction(hours))
      if (result.ok) {
        setSaved(value)
        setMessage(t("saved"))
      } else {
        setMessage(t(result.error === "unauthorized" ? "unauthorized" : "failed"))
      }
    })
  }

  return (
    <section className="space-y-3 rounded-xl border border-forest/20 bg-forest/5 p-5">
      <div>
        <h3 className="text-lg font-semibold text-forest">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          {t("label")}
          <select
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="block h-9 rounded-md border bg-white px-3"
          >
            <option value="">{t("never")}</option>
            {PENDING_HOURS_OPTIONS.map((hours) => (
              <option key={hours} value={hours}>
                {t("days", { days: hours / 24 })}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" disabled={isPending || value === saved}>
          {t("save")}
        </Button>
      </form>
      <p role="status" className="text-sm text-forest empty:hidden">
        {message}
      </p>
    </section>
  )
}
