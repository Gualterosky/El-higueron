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

/** Fields of the form, in the order they are shown. Texts in `Panel.content.prices.<key>`. */
const PRICE_FIELDS = ["climbing", "camping", "parkingCar", "parkingMotorcycle"] as const satisfies readonly (keyof SitePrices)[]

type PriceField = (typeof PRICE_FIELDS)[number]
type PriceDrafts = Record<PriceField, string>

const MAX_PRICE = 1_000_000

function toDrafts(prices: SitePrices): PriceDrafts {
  return Object.fromEntries(PRICE_FIELDS.map((field) => [field, String(prices[field])])) as PriceDrafts
}

export function AdminPricesSection({ initialPrices }: { initialPrices: SitePrices }) {
  const t = useTranslations("Panel.content.prices")
  const locale = useLocale() === "en" ? "en" : "es"
  const router = useRouter()
  const [drafts, setDrafts] = useState<PriceDrafts>(() => toDrafts(initialPrices))
  const [savedPrices, setSavedPrices] = useState(initialPrices)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<"saved" | "invalid" | "unauthorized" | "failed" | null>(null)

  const unchanged = PRICE_FIELDS.every((field) => drafts[field] === String(savedPrices[field]))

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus(null)
    const values = PRICE_FIELDS.map((field) => drafts[field].trim())
    if (values.some((value) => !/^\d+$/.test(value) || Number(value) > MAX_PRICE)) {
      setStatus("invalid")
      return
    }
    const prices = Object.fromEntries(PRICE_FIELDS.map((field, index) => [field, Number(values[index])])) as SitePrices

    setSaving(true)
    try {
      const result = await setSitePricesAction(prices)
      if (!result.ok) {
        setStatus(result.error === "invalid_price" ? "invalid" : result.error)
        return
      }
      setSavedPrices(result.prices)
      setDrafts(toDrafts(result.prices))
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
          {PRICE_FIELDS.map((field) => (
            <div key={field} className="space-y-1.5">
              <Label htmlFor={`price-${field}`}>{t(field)}</Label>
              <Input
                id={`price-${field}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_PRICE}
                step={1}
                required
                value={drafts[field]}
                onChange={(event) => {
                  const value = event.target.value
                  setDrafts((current) => ({ ...current, [field]: value }))
                  setStatus(null)
                }}
                disabled={saving}
              />
              <p className="text-xs text-muted-foreground">{t(`${field}Hint`)}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {t("current", {
            climbing: formatCop(savedPrices.climbing, locale),
            camping: formatCop(savedPrices.camping, locale),
            car: formatCop(savedPrices.parkingCar, locale),
            motorcycle: formatCop(savedPrices.parkingMotorcycle, locale),
          })}
        </p>
        <Button type="submit" disabled={saving || unchanged}>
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
