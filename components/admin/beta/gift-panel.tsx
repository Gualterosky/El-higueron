"use client"

import { useMemo, useState } from "react"
import { Check, Copy, Gift } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { createVoucherAction, moveVoucherAction, redeemVoucherAction } from "@/lib/beta/actions"
import type { VoucherRow } from "@/lib/beta/queries"
import {
  MAX_MESSAGE_LENGTH,
  MAX_NAME_LENGTH,
  nextVoucherStatuses,
  normalizeVoucher,
  voucherAmount,
  type VoucherKind,
  type VoucherStatus,
} from "@/lib/beta/voucher"
import { formatDate } from "@/lib/format-date"
import { MAX_NIGHTS, MAX_PEOPLE, formatCop } from "@/lib/reservas/pricing"
import type { SitePrices } from "@/lib/site-settings/types"
import { cn } from "@/lib/utils"
import { BetaTabs, Choice, FOCUS, PRIMARY, SECONDARY } from "./beta-parts"
import { FIELD, IdeaError, useIdeaAction } from "./idea-parts"

type Props = { vouchers: VoucherRow[]; prices: SitePrices }

const STATUS_STYLE: Record<VoucherStatus, string> = {
  pending: "border-[#e5a765] bg-[#ffd9a8] text-[#4a2300]",
  paid: "border-forest bg-forest text-white",
  redeemed: "border-forest/40 bg-beige text-forest",
  cancelled: "border-dashed border-[#8a7a68] bg-white text-[#5c4a3a]",
}

/** The voucher as it would be given: kind, who it is for, the message and the code. */
function VoucherCard({ voucher, label, brand }: { voucher: Pick<VoucherRow, "code" | "recipientName" | "message" | "kind" | "people" | "nights">; label: string; brand: string }) {
  const t = useTranslations("Panel.beta.ideas.gift")
  return (
    <div className="space-y-4 rounded-2xl bg-forest p-5 text-white shadow-md">
      <p className="flex items-center gap-2 text-sm text-white/85">
        <Gift aria-hidden="true" className="size-4" />
        <span className="font-brand text-base">{brand}</span>
      </p>
      <p className="font-title text-3xl leading-tight">{label}</p>
      <p className="text-base">{t("forName", { name: voucher.recipientName || t("namePlaceholder") })}</p>
      {voucher.message ? <p className="whitespace-pre-line break-words text-base italic text-white/90">“{voucher.message}”</p> : null}
      <p className="rounded-lg bg-white/15 px-3 py-2 text-center text-xl font-semibold tracking-widest tabular-nums">{voucher.code}</p>
    </div>
  )
}

/** Bono de regalo: make a voucher, let the team confirm its payment and mark it as used. */
export function GiftPanel({ vouchers, prices }: Props) {
  const t = useTranslations("Panel.beta.ideas.gift")
  const locale = useLocale()
  const money = (value: number) => formatCop(value, locale === "en" ? "en" : "es")
  const { run, pending, error } = useIdeaAction()

  const [kind, setKind] = useState<VoucherKind>("climb_day")
  const [people, setPeople] = useState("2")
  const [nights, setNights] = useState("1")
  const [recipient, setRecipient] = useState("")
  const [message, setMessage] = useState("")
  const [created, setCreated] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [redeemCode, setRedeemCode] = useState("")
  const [redeemed, setRedeemed] = useState<string | null>(null)

  const options = useMemo(() => normalizeVoucher({ kind, people: Number(people), nights: Number(nights) }), [kind, people, nights])
  const amount = voucherAmount(options, prices)
  const kindLabel = (value: VoucherKind, people: number, nightCount: number) =>
    value === "climb_day" ? t("kinds.climb_day", { people }) : t("kinds.camping_night", { people, nights: nightCount })

  async function create(event: React.FormEvent) {
    event.preventDefault()
    const result = await run(() => createVoucherAction({ ...options, recipientName: recipient, message }))
    if (result?.ok) {
      setCreated(result.code)
      setRecipient("")
      setMessage("")
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode((current) => (current === code ? null : current)), 2500)
    } catch {
      setCopiedCode(null)
    }
  }

  async function redeem(event: React.FormEvent) {
    event.preventDefault()
    setRedeemed(null)
    const result = await run(() => redeemVoucherAction(redeemCode))
    if (result?.ok) {
      setRedeemed(result.code)
      setRedeemCode("")
    }
  }

  const make = (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <form onSubmit={create} className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{t("kindLabel")}</legend>
          <div className="flex flex-wrap gap-2">
            <Choice active={kind === "climb_day"} onClick={() => setKind("climb_day")}>{t("kindDay")}</Choice>
            <Choice active={kind === "camping_night"} onClick={() => setKind("camping_night")}>{t("kindCamping")}</Choice>
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="gift-people" className="text-sm font-semibold">{t("people")}</label>
            <input id="gift-people" type="number" inputMode="numeric" min={1} max={MAX_PEOPLE} value={people} onChange={(event) => setPeople(event.target.value)} className={cn(FIELD, "tabular-nums")} />
          </div>
          {kind === "camping_night" ? (
            <div className="space-y-1.5">
              <label htmlFor="gift-nights" className="text-sm font-semibold">{t("nights")}</label>
              <input id="gift-nights" type="number" inputMode="numeric" min={1} max={MAX_NIGHTS} value={nights} onChange={(event) => setNights(event.target.value)} className={cn(FIELD, "tabular-nums")} />
            </div>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="gift-name" className="text-sm font-semibold">{t("recipient")}</label>
          <input id="gift-name" value={recipient} onChange={(event) => setRecipient(event.target.value)} maxLength={MAX_NAME_LENGTH} className={FIELD} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="gift-message" className="text-sm font-semibold">{t("message")}</label>
          <textarea id="gift-message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={MAX_MESSAGE_LENGTH} rows={3} className={cn(FIELD, "resize-y")} />
          <p className="text-right text-xs text-muted-foreground tabular-nums">{message.length}/{MAX_MESSAGE_LENGTH}</p>
        </div>
        <p className="flex items-baseline justify-between gap-4 rounded-xl bg-beige/60 px-4 py-3">
          <span>{t("amount")}</span>
          <span className="text-2xl font-semibold tabular-nums">{money(amount)}</span>
        </p>
        <p className="text-sm text-muted-foreground">{t("amountNote")}</p>
        <IdeaError error={error} />
        <button type="submit" disabled={pending || recipient.trim().length === 0} className={PRIMARY}>{t("create")}</button>
        {created ? (
          <p role="status" className="rounded-lg bg-beige px-4 py-3 text-forest">{t("created", { code: created })}</p>
        ) : null}
      </form>
      <div className="space-y-3 self-start lg:sticky lg:top-6">
        <p className="text-sm font-semibold">{t("preview")}</p>
        <VoucherCard
          voucher={{ code: created ?? "HIG-XXXX-XXXX", recipientName: recipient.trim(), message: message.trim(), ...options }}
          label={kindLabel(kind, options.people, options.nights)}
          brand={t("brand")}
        />
      </div>
    </div>
  )

  const list = (
    <div className="space-y-6">
      <form onSubmit={redeem} className="flex flex-wrap items-end gap-3 rounded-xl border border-forest/20 bg-white p-4">
        <div className="min-w-56 flex-1 space-y-1.5">
          <label htmlFor="gift-redeem" className="text-sm font-semibold">{t("redeemLabel")}</label>
          <input id="gift-redeem" value={redeemCode} onChange={(event) => setRedeemCode(event.target.value)} placeholder="HIG-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" className={cn(FIELD, "uppercase tracking-widest")} />
        </div>
        <button type="submit" disabled={pending || redeemCode.trim().length === 0} className={PRIMARY}>{t("redeem")}</button>
        {redeemed ? <p role="status" className="basis-full text-forest">{t("redeemed", { code: redeemed })}</p> : null}
      </form>
      <IdeaError error={error} />
      {vouchers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-forest/30 px-4 py-8 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="space-y-3">
          {vouchers.map((voucher) => (
            <li key={voucher.code} className="space-y-3 rounded-xl border border-forest/20 bg-white p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-lg font-semibold tracking-widest tabular-nums">{voucher.code}</span>
                <button type="button" onClick={() => void copy(voucher.code)} aria-label={t("copyCode")} className={cn("flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-beige/60", FOCUS)}>
                  {copiedCode === voucher.code ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                </button>
                <span className={cn("rounded-lg border px-2 py-1 text-sm font-semibold", STATUS_STYLE[voucher.status])}>{t(`status.${voucher.status}`)}</span>
                <span className="ml-auto text-lg font-semibold tabular-nums">{money(voucher.amount)}</span>
              </div>
              <p className="text-base">
                {kindLabel(voucher.kind, voucher.people, voucher.nights)}
                <span className="text-muted-foreground"> · {t("forName", { name: voucher.recipientName })}</span>
              </p>
              <p className="text-sm text-muted-foreground">{t("madeBy", { name: voucher.createdBy ?? "–", date: formatDate(voucher.createdAt, locale) })}</p>
              {nextVoucherStatuses(voucher.status).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {nextVoucherStatuses(voucher.status).map((next) => (
                    <button key={next} type="button" disabled={pending} onClick={() => void run(() => moveVoucherAction({ code: voucher.code, to: next }))} className={next === "cancelled" ? SECONDARY : cn(PRIMARY, "min-h-11 px-4 text-sm")}>
                      {t(`moves.${next}`)}
                    </button>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  return (
    <BetaTabs
      label={t("tabsLabel")}
      defaultTab="make"
      keep
      tabs={[
        { key: "make", name: t("tabs.make"), content: make },
        { key: "list", name: t("tabs.list", { count: vouchers.length }), content: list },
      ]}
    />
  )
}
