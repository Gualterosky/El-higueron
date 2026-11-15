"use client"

import { useState, type FormEvent } from "react"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatCop } from "@/lib/reservas/pricing"
import { setSitePricesAction } from "@/lib/site-settings/actions"
import type { SitePrices } from "@/lib/site-settings/types"

export function AdminPricesSection({ initialPrices }: { initialPrices: SitePrices }) {
  const t = useTranslations("Panel.content.prices")
  const locale = useLocale() === "en" ? "en" : "es"
  const router = useRouter()
  const [climbing, setClimbing] = useState(String(initialPrices.climbing))
  const [camping, setCamping] = useState(String(initialPrices.camping))
  const [savedPrices, setSavedPrices] = useState(initialPrices)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<"saved" | "invalid" | "unauthorized" | "failed" | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus(null)
    const values = [climbing.trim(), camping.trim()]
    if (values.some((value) => !/^\d+$/.test(value))) {
      setStatus("invalid")
      return
    }
    const prices = { climbing: Number(values[0]), camping: Number(values[1]) }
    if (Object.values(prices).some((value) => !Number.isInteger(value) || value > 1_000_000)) {
      setStatus("invalid")
      return
    }

    setSaving(true)
    try {
      const result = await setSitePricesAction(prices)
      if (!result.ok) {
        setStatus(result.error === "invalid_price" ? "invalid" : result.error)
        return
      }
      setSavedPrices(result.prices)
      setClimbing(String(result.prices.climbing))
      setCamping(String(result.prices.camping))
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
          <div className="space-y-1.5">
            <Label htmlFor="climbing-price">{t("climbing")}</Label>
            <Input
              id="climbing-price"
              type="number"
              inputMode="numeric"
              min={0}
              max={1_000_000}
              step={1}
              required
              value={climbing}
              onChange={(event) => { setClimbing(event.target.value); setStatus(null) }}
              disabled={saving}
            />
            <p className="text-xs text-muted-foreground">{t("climbingHint")}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="camping-price">{t("camping")}</Label>
            <Input
              id="camping-price"
              type="number"
              inputMode="numeric"
              min={0}
              max={1_000_000}
              step={1}
              required
              value={camping}
              onChange={(event) => { setCamping(event.target.value); setStatus(null) }}
              disabled={saving}
            />
            <p className="text-xs text-muted-foreground">{t("campingHint")}</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {t("current", {
            climbing: formatCop(savedPrices.climbing, locale),
            camping: formatCop(savedPrices.camping, locale),
          })}
        </p>
        <Button type="submit" disabled={saving || (
          climbing === String(savedPrices.climbing) && camping === String(savedPrices.camping)
        )}>
          {saving ? t("saving") : t("save")}
        </Button>
        {status && (
          <p role={status === "saved" ? "status" : "alert"} className={status === "saved" ? "text-sm text-forest" : "text-sm text-destructive"}>
            {t(status)}
          </p>
        )}
      </form>
    </section>
  )
}
