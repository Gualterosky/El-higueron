"use client"

import { useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"
import { useRouter } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { setCampingCapacityAction } from "@/lib/site-settings/actions"
import type { NightOccupancy } from "@/lib/reservas/occupancy"

export function AdminCampingCapacitySection({
  initialCapacity,
  upcoming,
}: {
  initialCapacity: number | null
  upcoming: NightOccupancy[]
}) {
  const t = useTranslations("Panel.content.capacity")
  const router = useRouter()
  const [value, setValue] = useState(initialCapacity == null ? "" : String(initialCapacity))
  const [current, setCurrent] = useState(initialCapacity)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const capacity = value.trim() === "" ? null : Number(value)
    if (capacity != null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 500)) {
      setMessage(t("invalid_capacity"))
      return
    }
    if (capacity === null && current !== null && !window.confirm(t("disableConfirm"))) return
    setSaving(true)
    setMessage(null)
    try {
      const result = await setCampingCapacityAction(capacity)
      if (result.ok) {
        setCurrent(result.capacity)
        setMessage(t("saved"))
        router.refresh()
      } else {
        setMessage(t(result.error))
      }
    } catch {
      setMessage(t("failed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-forest/20 bg-forest/5 p-5">
      <div>
        <h3 className="text-lg font-semibold text-forest">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">{t("label")}
          <Input type="number" min={1} max={500} step={1} value={value}
            onChange={(event) => setValue(event.target.value)} placeholder={t("placeholder")} className="w-44" />
        </label>
        <Button type="submit" disabled={saving || (current == null ? value === "" : value === String(current))}>
          {saving ? t("saving") : t("save")}
        </Button>
      </form>
      <p className="text-sm">{current == null ? t("unconfigured") : t("current", { capacity: current })}</p>
      {message && <p role="status" className="text-sm text-forest">{message}</p>}
      <div className="flex flex-wrap gap-2 text-xs">
        {upcoming.map((night) => <span key={night.date} className="rounded bg-white p-2">
          {night.date}: {night.booked} {t("booked")}
        </span>)}
      </div>
    </section>
  )
}
