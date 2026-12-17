"use client"

import { useMemo, useState } from "react"
import { Check, Copy } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import {
  GROUP_OCCASIONS,
  MAX_DISCOUNT,
  MAX_EXTRAS,
  MAX_EXTRA_NAME_LENGTH,
  MAX_GROUP_PEOPLE,
  calcGroupQuote,
  type GroupExtra,
  type GroupOccasion,
} from "@/lib/beta/content"
import { MAX_NIGHTS, formatCop } from "@/lib/reservas/pricing"
import { cn } from "@/lib/utils"
import { FOCUS, PRIMARY, SECONDARY } from "./beta-parts"
import { FIELD } from "./idea-parts"

type Props = { prices: { climbing: number; camping: number } }

type ExtraDraft = GroupExtra & { id: number }

/** Cotizador para grupos y celebraciones: the team prices the extras by hand and copies the request for WhatsApp. */
export function GroupPanel({ prices }: Props) {
  const t = useTranslations("Panel.beta.ideas.group")
  const locale = useLocale()
  const money = (value: number) => formatCop(value, locale === "en" ? "en" : "es")

  const [occasion, setOccasion] = useState<GroupOccasion>("birthday")
  const [people, setPeople] = useState("12")
  const [nights, setNights] = useState("1")
  const [discount, setDiscount] = useState("0")
  const [extras, setExtras] = useState<ExtraDraft[]>([])
  const [nextId, setNextId] = useState(1)
  const [copied, setCopied] = useState(false)

  const quote = useMemo(
    () => calcGroupQuote({ people: Number(people), nights: Number(nights), discountPercent: Number(discount), extras }, prices),
    [people, nights, discount, extras, prices],
  )
  const count = Math.min(MAX_GROUP_PEOPLE, Math.max(1, Math.trunc(Number(people)) || 1))
  const nightCount = Math.min(MAX_NIGHTS, Math.max(0, Math.trunc(Number(nights)) || 0))

  const update = (id: number, patch: Partial<GroupExtra>) => setExtras((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))

  const request = [
    t("request.hello"),
    t("request.occasion", { occasion: t(`occasions.${occasion}`) }),
    t("request.people", { count }),
    nightCount > 0 ? t("request.nights", { count: nightCount }) : t("request.dayOnly"),
    ...quote.extras.map((extra) => t("request.extra", { name: extra.name })),
    t("request.estimate", { total: money(quote.total) }),
  ].join("\n")

  async function copy() {
    try {
      await navigator.clipboard.writeText(request)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{t("occasionLabel")}</legend>
          <div className="flex flex-wrap gap-2">
            {GROUP_OCCASIONS.map((value) => (
              <button key={value} type="button" aria-pressed={occasion === value} onClick={() => setOccasion(value)} className={cn("min-h-11 rounded-lg border px-4 py-2 text-[15px] font-semibold", FOCUS, occasion === value ? "border-forest bg-forest text-white" : "border-forest/30 bg-white text-forest hover:bg-beige/50")}>
                {t(`occasions.${value}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="group-people" className="text-sm font-semibold">{t("people")}</label>
            <input id="group-people" type="number" inputMode="numeric" min={1} max={MAX_GROUP_PEOPLE} value={people} onChange={(event) => setPeople(event.target.value)} className={cn(FIELD, "tabular-nums")} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="group-nights" className="text-sm font-semibold">{t("nights")}</label>
            <input id="group-nights" type="number" inputMode="numeric" min={0} max={MAX_NIGHTS} value={nights} onChange={(event) => setNights(event.target.value)} className={cn(FIELD, "tabular-nums")} />
            <p className="text-xs text-muted-foreground">{t("nightsHint")}</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="group-discount" className="text-sm font-semibold">{t("discount")}</label>
            <input id="group-discount" type="number" inputMode="numeric" min={0} max={MAX_DISCOUNT} value={discount} onChange={(event) => setDiscount(event.target.value)} className={cn(FIELD, "tabular-nums")} />
            <p className="text-xs text-muted-foreground">{t("discountHint", { max: MAX_DISCOUNT })}</p>
          </div>
        </div>

        <section aria-labelledby="group-extras" className="space-y-3">
          <h3 id="group-extras" className="font-title text-2xl">{t("extrasTitle")}</h3>
          <p className="text-sm text-muted-foreground">{t("extrasText")}</p>
          {extras.map((extra, index) => (
            <div key={extra.id} className="grid gap-3 rounded-xl border border-forest/20 bg-white p-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto_auto] sm:items-end">
              <div className="space-y-1.5">
                <label htmlFor={`extra-name-${extra.id}`} className="text-sm font-semibold">{t("extraName", { index: index + 1 })}</label>
                <input id={`extra-name-${extra.id}`} value={extra.name} onChange={(event) => update(extra.id, { name: event.target.value })} maxLength={MAX_EXTRA_NAME_LENGTH} autoComplete="off" className={FIELD} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`extra-price-${extra.id}`} className="text-sm font-semibold">{t("extraPrice")}</label>
                <input id={`extra-price-${extra.id}`} type="number" inputMode="numeric" min={0} value={extra.price || ""} onChange={(event) => update(extra.id, { price: Number(event.target.value) })} className={cn(FIELD, "tabular-nums")} />
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={extra.perPerson} onChange={(event) => update(extra.id, { perPerson: event.target.checked })} className={cn("size-5 accent-[#2d5a3d]", FOCUS)} />
                {t("perPerson")}
              </label>
              <button type="button" onClick={() => setExtras((rows) => rows.filter((row) => row.id !== extra.id))} className={SECONDARY}>{t("removeExtra")}</button>
            </div>
          ))}
          {extras.length < MAX_EXTRAS ? (
            <button type="button" onClick={() => { setExtras((rows) => [...rows, { id: nextId, name: "", price: 0, perPerson: false }]); setNextId((value) => value + 1) }} className={SECONDARY}>{t("addExtra")}</button>
          ) : null}
        </section>
      </div>

      <div className="space-y-4">
        <div aria-live="polite" className="space-y-2 rounded-xl border border-forest/20 bg-white p-5">
          <h3 className="font-title text-2xl">{t("quoteTitle")}</h3>
          <p className="flex justify-between gap-4"><span>{nightCount > 0 ? t("entryCamping", { people: count, nights: nightCount }) : t("entryDay", { people: count })}</span><b className="tabular-nums">{money(quote.entry)}</b></p>
          {quote.extras.map((extra, index) => (
            <p key={index} className="flex justify-between gap-4"><span className="break-words">{extra.name}</span><b className="tabular-nums">{money(extra.amount)}</b></p>
          ))}
          {quote.discount > 0 ? <p className="flex justify-between gap-4"><span>{t("discountLine")}</span><b className="tabular-nums">−{money(quote.discount)}</b></p> : null}
          <p className="flex items-baseline justify-between gap-4 border-t border-dashed border-forest/30 pt-3 text-lg"><span>{t("total")}</span><b className="text-3xl tabular-nums">{money(quote.total)}</b></p>
          <p className="flex justify-between gap-4"><span>{t("perPerson")}</span><b className="tabular-nums">{money(quote.perPerson)}</b></p>
          <p className="text-sm text-muted-foreground">{t("quoteHint")}</p>
        </div>
        <button type="button" onClick={() => void copy()} className={PRIMARY}>
          {copied ? <Check aria-hidden="true" className="size-5" /> : <Copy aria-hidden="true" className="size-5" />}
          {copied ? t("copied") : t("copy")}
        </button>
        <pre className="whitespace-pre-wrap break-words rounded-xl bg-beige/60 p-4 font-sans text-sm">{request}</pre>
      </div>
    </div>
  )
}
