"use client"

import { useId, useMemo, useState } from "react"
import { Check, Copy } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { bringList, calcPlan, normalizePlan, type PlanInput, type PlanPrices } from "@/lib/beta/plan"
import { MAX_NIGHTS, MAX_PEOPLE, formatCop } from "@/lib/reservas/pricing"
import { cn } from "@/lib/utils"
import { Choice, FOCUS, SECONDARY } from "./beta-parts"
import { FIELD } from "./idea-parts"

type Props = { prices: PlanPrices; tentsAvailable: number }

const asNumber = (value: string) => Number(value) || 0

/** One number of the form. It is kept as text so the box can be emptied while typing. */
function NumberField({ label, hint, value, onChange, max }: { label: string; hint?: string; value: string; onChange: (value: string) => void; max: number }) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <input id={id} type="number" inputMode="numeric" min={0} max={max} value={value} onChange={(event) => onChange(event.target.value)} className={cn(FIELD, "tabular-nums")} />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

/** Arma tu plan: what a visit costs, what each person pays and what to bring. */
export function PlanPanel({ prices, tentsAvailable }: Props) {
  const t = useTranslations("Panel.beta.ideas.plan")
  const locale = useLocale()
  const money = (value: number) => formatCop(value, locale === "en" ? "en" : "es")

  const [camping, setCamping] = useState(false)
  const [form, setForm] = useState({ people: "2", nights: "1", tents: "1", cars: "0", motorcycles: "0" })
  const [packed, setPacked] = useState<Set<string>>(new Set())
  const [copied, setCopied] = useState(false)
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))

  const input: PlanInput = useMemo(
    () => normalizePlan({
      people: asNumber(form.people),
      nights: camping ? Math.max(1, asNumber(form.nights)) : 0,
      tents: camping ? asNumber(form.tents) : 0,
      cars: asNumber(form.cars),
      motorcycles: asNumber(form.motorcycles),
    }),
    [form, camping],
  )
  const result = useMemo(() => calcPlan(input, prices), [input, prices])
  const bring = useMemo(() => bringList(input), [input])

  const lines = [
    { label: camping ? t("lines.camping", { people: input.people, nights: input.nights }) : t("lines.day", { people: input.people }), value: result.entry },
    ...(camping && input.tents > 0 ? [{ label: t("lines.tents", { count: input.tents, nights: input.nights }), value: result.tents }] : []),
    ...(result.parking > 0 ? [{ label: t("lines.parking"), value: result.parking }] : []),
  ]

  function togglePacked(key: string) {
    setPacked((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }

  async function copy() {
    const text = [
      camping ? t("summary.camping", { people: input.people, nights: input.nights }) : t("summary.day", { people: input.people }),
      t("summary.total", { total: money(result.total), each: money(result.perPerson) }),
      `${t("bringTitle")}: ${bring.map((key) => t(`bring.${key}`)).join(", ")}`,
    ].join("\n")
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="space-y-6">
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{t("kindLabel")}</legend>
          <div className="flex flex-wrap gap-2">
            <Choice active={!camping} onClick={() => setCamping(false)}>{t("kindDay")}</Choice>
            <Choice active={camping} onClick={() => setCamping(true)}>{t("kindCamping")}</Choice>
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label={t("people")} value={form.people} onChange={set("people")} max={MAX_PEOPLE} />
          {camping ? <NumberField label={t("nights")} value={form.nights} onChange={set("nights")} max={MAX_NIGHTS} /> : null}
          {camping ? (
            <NumberField
              label={t("tents")}
              hint={prices.tentPerNight === null ? t("tentsNoPrice") : t("tentsHint", { price: money(prices.tentPerNight), available: tentsAvailable })}
              value={form.tents}
              onChange={set("tents")}
              max={MAX_PEOPLE}
            />
          ) : null}
          <NumberField label={t("cars")} hint={t("parkingHint", { price: money(prices.parkingCar) })} value={form.cars} onChange={set("cars")} max={MAX_PEOPLE} />
          <NumberField label={t("motorcycles")} hint={t("parkingHint", { price: money(prices.parkingMotorcycle) })} value={form.motorcycles} onChange={set("motorcycles")} max={MAX_PEOPLE} />
        </div>
        {camping && tentsAvailable > 0 && input.tents > tentsAvailable ? (
          <p role="status" className="rounded-lg bg-[#ffd9a8] px-4 py-3 text-[#3d1d00]">{t("tentsOver", { available: tentsAvailable })}</p>
        ) : null}

        <section aria-labelledby="plan-bring" className="space-y-3">
          <h3 id="plan-bring" className="font-title text-2xl">{t("bringTitle")}</h3>
          <p className="text-sm text-muted-foreground">{t("bringNote")}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {bring.map((key) => (
              <li key={key}>
                <label className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-forest/20 bg-white px-3 py-2", packed.has(key) && "bg-beige/60")}>
                  <input type="checkbox" checked={packed.has(key)} onChange={() => togglePacked(key)} className={cn("size-5 accent-[#2d5a3d]", FOCUS)} />
                  <span className={cn(packed.has(key) && "text-muted-foreground line-through")}>{t(`bring.${key}`)}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <aside aria-label={t("totalTitle")} className="space-y-4 self-start rounded-2xl bg-forest p-5 text-white lg:sticky lg:top-6">
        <h3 className="font-title text-2xl">{t("totalTitle")}</h3>
        <ul className="space-y-2 text-base">
          {lines.map(({ label, value }) => (
            <li key={label} className="flex justify-between gap-4">
              <span>{label}</span>
              <span className="tabular-nums">{value === null ? "–" : money(value)}</span>
            </li>
          ))}
        </ul>
        <p className="flex items-baseline justify-between gap-4 border-t border-white/30 pt-3">
          <span className="text-lg">{t("total")}</span>
          <span className="text-3xl font-semibold tabular-nums">{money(result.total)}</span>
        </p>
        <p className="flex items-baseline justify-between gap-4 rounded-lg bg-white/15 px-3 py-2">
          <span>{t("each", { people: input.people })}</span>
          <span className="text-xl font-semibold tabular-nums">{money(result.perPerson)}</span>
        </p>
        {result.tentPriceMissing ? <p className="rounded-lg bg-[#ffd9a8] px-3 py-2 text-sm text-[#3d1d00]">{t("tentsNoPriceTotal")}</p> : null}
        <p className="text-sm text-white/85">{camping ? t("campingNote") : t("dayNote")}</p>
        <button type="button" onClick={() => void copy()} className={cn(SECONDARY, "w-full")}>
          {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
          {copied ? t("copied") : t("copy")}
        </button>
      </aside>
    </div>
  )
}
