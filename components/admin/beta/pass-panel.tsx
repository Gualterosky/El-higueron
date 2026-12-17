"use client"

import { useId, useMemo, useState, useSyncExternalStore } from "react"
import { CalendarDays, Check, PhoneCall, ShieldCheck } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { encode } from "uqr"
import { checkInPassAction, cancelPassAction, createPassAction, lookupPassAction } from "@/lib/beta/pass-actions"
import { dayLabel } from "@/lib/beta/dates"
import { normalizeTrip, passTotal, type GatePass, type PassRow, type PassStatus } from "@/lib/beta/pass"
import { VISITOR_ACTIVITIES, type VisitorActivity } from "@/lib/ingresos/types"
import { MAX_NIGHTS, MAX_PEOPLE, formatCop } from "@/lib/reservas/pricing"
import { cn } from "@/lib/utils"
import { BetaTabs, Choice, FOCUS, PRIMARY, SECONDARY } from "./beta-parts"
import { FIELD, IdeaError, useIdeaAction } from "./idea-parts"

type Props = {
  passes: PassRow[]
  today: GatePass[]
  prices: { climbing: number; camping: number }
  todayDate: string
  /** Opening hours already written for the language of the page (the same text on server and browser). */
  hours: { weekdays: string; weekends: string }
  /** The pass of the code in the address, when the team scanned a QR. */
  initialPass: GatePass | null
}

const STATUS_STYLE: Record<PassStatus, string> = {
  issued: "border-forest bg-forest text-white",
  used: "border-forest/40 bg-beige text-forest",
  cancelled: "border-dashed border-[#8a7a68] bg-white text-[#5c4a3a]",
}

/** The code as a QR. It holds the address of the entrance tab with the code, so a phone camera opens it. */
function PassQr({ code, label }: { code: string; label: string }) {
  // The address is only known in the browser: the server renders it empty and the browser fills it in.
  const page = useSyncExternalStore(
    () => () => {},
    () => `${window.location.origin}${window.location.pathname}`,
    () => "",
  )
  const qr = useMemo(() => (page ? encode(`${page}?codigo=${code}`, { ecc: "M", border: 2 }) : null), [page, code])
  return (
    <div className="flex size-44 shrink-0 items-center justify-center rounded-xl bg-white p-2">
      {qr ? (
        <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={label} shapeRendering="crispEdges" className="size-full">
          {qr.data.flatMap((row, y) => row.map((on, x) => (on ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#1f3a2a" /> : null)))}
        </svg>
      ) : null}
    </div>
  )
}

function tripText(t: ReturnType<typeof useTranslations>, pass: Pick<PassRow, "activity" | "people" | "nights">) {
  return pass.activity === "camping" ? t("tripCamping", { people: pass.people, nights: pass.nights }) : t("tripDay", { people: pass.people, activity: t(`activities.${pass.activity}`) })
}

/** Pase de llegada: made by the visitor before arriving and checked in by the team at the entrance. */
export function PassPanel({ passes, today, prices, todayDate, hours, initialPass }: Props) {
  const t = useTranslations("Panel.beta.ideas.pass")
  const locale = useLocale()
  const money = (value: number) => formatCop(value, locale === "en" ? "en" : "es")
  const { run, pending, error } = useIdeaAction()

  // ---- Mi pase
  const [activity, setActivity] = useState<VisitorActivity>("escalada")
  const [people, setPeople] = useState("2")
  const [climbers, setClimbers] = useState("2")
  const [nights, setNights] = useState("1")
  const [arrival, setArrival] = useState(todayDate)
  const [emergencyName, setEmergencyName] = useState("")
  const [emergencyPhone, setEmergencyPhone] = useState("")
  const [accepted, setAccepted] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const termsId = useId()

  const trip = useMemo(() => normalizeTrip({ activity, people: Number(people), climbers: Number(climbers), nights: Number(nights) }), [activity, people, climbers, nights])
  const total = passTotal(trip, prices)

  async function create(event: React.FormEvent) {
    event.preventDefault()
    const result = await run(() => createPassAction({ ...trip, arrivalDate: arrival, emergencyName, emergencyPhone, rulesAccepted: true as const }))
    if (result?.ok) {
      setCreated(result.code)
      setAccepted(false)
    }
  }

  // ---- En la entrada
  const [code, setCode] = useState(initialPass?.code ?? "")
  const [current, setCurrent] = useState<GatePass | null>(initialPass)
  const [amount, setAmount] = useState(initialPass ? String(initialPass.total) : "")
  const [registered, setRegistered] = useState(false)

  function open(pass: GatePass) {
    setCurrent(pass)
    setAmount(String(pass.total))
    setRegistered(false)
  }

  async function search(raw: string) {
    setCurrent(null)
    const result = await run(() => lookupPassAction(raw))
    if (result?.ok) open(result.pass)
  }

  async function checkIn() {
    if (!current) return
    const paid = Number(amount)
    const result = await run(() => checkInPassAction({ code: current.code, amountPaid: Number.isFinite(paid) && paid !== current.total ? Math.max(0, Math.trunc(paid)) : null }))
    if (result?.ok) {
      setRegistered(true)
      setCurrent({ ...current, status: "used" })
    }
  }

  const mine = (
    <div className="space-y-8">
      <form onSubmit={create} className="space-y-5 rounded-xl border border-forest/20 bg-white p-4 sm:p-5">
        <h3 className="font-title text-2xl">{t("formTitle")}</h3>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{t("activityLabel")}</legend>
          <div className="flex flex-wrap gap-2">
            {VISITOR_ACTIVITIES.map((value) => (
              <Choice key={value} active={activity === value} onClick={() => setActivity(value)}>{t(`activities.${value}`)}</Choice>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="pass-people" className="text-sm font-semibold">{t("people")}</label>
            <input id="pass-people" type="number" inputMode="numeric" min={1} max={MAX_PEOPLE} value={people} onChange={(event) => setPeople(event.target.value)} className={cn(FIELD, "tabular-nums")} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="pass-arrival" className="text-sm font-semibold">{t("arrival")}</label>
            <input id="pass-arrival" type="date" min={todayDate} value={arrival} onChange={(event) => setArrival(event.target.value)} className={FIELD} />
          </div>
          {activity === "camping" ? (
            <>
              <div className="space-y-1.5">
                <label htmlFor="pass-nights" className="text-sm font-semibold">{t("nights")}</label>
                <input id="pass-nights" type="number" inputMode="numeric" min={1} max={MAX_NIGHTS} value={nights} onChange={(event) => setNights(event.target.value)} className={cn(FIELD, "tabular-nums")} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="pass-climbers" className="text-sm font-semibold">{t("climbers")}</label>
                <input id="pass-climbers" type="number" inputMode="numeric" min={0} max={MAX_PEOPLE} value={climbers} onChange={(event) => setClimbers(event.target.value)} className={cn(FIELD, "tabular-nums")} />
                <p className="text-xs text-muted-foreground">{t("climbersHint")}</p>
              </div>
            </>
          ) : null}
        </div>

        <fieldset className="space-y-3 rounded-lg bg-beige/60 p-4">
          <legend className="px-1 text-sm font-semibold">{t("emergencyTitle")}</legend>
          <p className="text-sm text-muted-foreground">{t("emergencyText")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="pass-em-name" className="text-sm font-semibold">{t("emergencyName")}</label>
              <input id="pass-em-name" value={emergencyName} onChange={(event) => setEmergencyName(event.target.value)} maxLength={60} autoComplete="off" className={FIELD} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pass-em-phone" className="text-sm font-semibold">{t("emergencyPhone")}</label>
              <input id="pass-em-phone" type="tel" value={emergencyPhone} onChange={(event) => setEmergencyPhone(event.target.value)} maxLength={30} autoComplete="off" className={FIELD} />
            </div>
          </div>
        </fieldset>

        <section aria-labelledby="pass-basics" className="space-y-2">
          <h4 id="pass-basics" className="text-sm font-semibold">{t("basicsTitle")}</h4>
          <ul className="list-disc space-y-1 pl-5 text-base">
            <li>{t("basics.payment")}</li>
            <li>{t("basics.pets")}</li>
            <li>{t("basics.hours", hours)}</li>
          </ul>
        </section>

        <label htmlFor={termsId} className="flex cursor-pointer items-start gap-3">
          <input id={termsId} type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className={cn("mt-1 size-5 shrink-0 accent-[#2d5a3d]", FOCUS)} />
          <span className="text-base">
            {t.rich("terms", {
              link: (chunks) => (
                <a href={`/${locale}/terminos-y-condiciones`} target="_blank" rel="noopener noreferrer" className="font-semibold text-forest underline underline-offset-2">{chunks}</a>
              ),
            })}
          </span>
        </label>

        <p className="flex items-baseline justify-between gap-4 rounded-xl bg-beige/60 px-4 py-3">
          <span>{t("total")}</span>
          <span className="text-2xl font-semibold tabular-nums">{money(total)}</span>
        </p>
        <IdeaError error={error} />
        <button type="submit" disabled={pending || !accepted || emergencyName.trim().length < 2 || emergencyPhone.trim().length < 7} className={PRIMARY}>{t("create")}</button>
        {created ? <p role="status" className="rounded-lg bg-beige px-4 py-3 text-forest">{t("created", { code: created })}</p> : null}
      </form>

      <section aria-labelledby="pass-mine" className="space-y-3">
        <h3 id="pass-mine" className="font-title text-2xl">{t("myTitle")}</h3>
        {passes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-forest/30 px-4 py-8 text-center text-muted-foreground">{t("noPasses")}</p>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {passes.map((pass) => (
              <li key={pass.code} className="flex flex-wrap items-center gap-4 rounded-xl border border-forest/20 bg-white p-4">
                {pass.status === "issued" ? <PassQr code={pass.code} label={t("qrLabel", { code: pass.code })} /> : null}
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold tracking-widest tabular-nums">{pass.code}</span>
                    <span className={cn("rounded-lg border px-2 py-1 text-sm font-semibold", STATUS_STYLE[pass.status])}>{t(`status.${pass.status}`)}</span>
                  </p>
                  <p className="text-base">{tripText(t, pass)}</p>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
                    <CalendarDays aria-hidden="true" className="size-4" />
                    {t("forDate", { date: dayLabel(pass.arrivalDate, locale) })}
                  </p>
                  {pass.status === "issued" ? (
                    <>
                      <p className="text-sm text-muted-foreground">{t("qrHint")}</p>
                      <button type="button" disabled={pending} onClick={() => void run(() => cancelPassAction(pass.code))} className={SECONDARY}>{t("cancel")}</button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )

  const gate = (
    <div className="space-y-8">
      <form onSubmit={(event) => { event.preventDefault(); void search(code) }} className="flex flex-wrap items-end gap-3 rounded-xl border border-forest/20 bg-white p-4">
        <div className="min-w-56 flex-1 space-y-1.5">
          <label htmlFor="pass-code" className="text-sm font-semibold">{t("codeLabel")}</label>
          <input id="pass-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="PAS-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" className={cn(FIELD, "uppercase tracking-widest")} />
        </div>
        <button type="submit" disabled={pending || code.trim().length === 0} className={PRIMARY}>{t("search")}</button>
      </form>
      <IdeaError error={error} />

      {current ? (
        <article aria-label={t("detailLabel", { code: current.code })} className="space-y-4 rounded-2xl border border-forest bg-white p-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xl font-semibold tracking-widest tabular-nums">{current.code}</p>
            <span className={cn("rounded-lg border px-2 py-1 text-sm font-semibold", STATUS_STYLE[current.status])}>{t(`status.${current.status}`)}</span>
          </div>
          <p className="text-lg">{t("owner", { name: current.owner })} · {tripText(t, current)}</p>
          {current.arrivalDate !== todayDate && current.status === "issued" ? (
            <p role="status" className="rounded-lg bg-[#ffd9a8] px-4 py-3 text-[#3d1d00]">{t("otherDay", { date: dayLabel(current.arrivalDate, locale) })}</p>
          ) : null}
          <p className="flex items-start gap-2 rounded-lg bg-beige/60 px-4 py-3">
            <PhoneCall aria-hidden="true" className="mt-1 size-4 shrink-0" />
            <span>
              <span className="block text-sm text-muted-foreground">{t("emergencyTitle")}</span>
              <span className="block break-words font-semibold">{current.emergencyName} · {current.emergencyPhone}</span>
            </span>
          </p>
          {current.status === "issued" ? (
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-48 space-y-1.5">
                <label htmlFor="pass-amount" className="text-sm font-semibold">{t("amountLabel", { total: money(current.total) })}</label>
                <input id="pass-amount" type="number" inputMode="numeric" min={0} value={amount} onChange={(event) => setAmount(event.target.value)} className={cn(FIELD, "tabular-nums")} />
              </div>
              <button type="button" disabled={pending || amount.trim() === ""} onClick={() => void checkIn()} className={PRIMARY}>
                <ShieldCheck aria-hidden="true" className="size-5" />
                {t("register")}
              </button>
            </div>
          ) : (
            <p className="text-muted-foreground">{registered ? t("registered") : current.status === "used" ? t("alreadyUsed") : t("wasCancelled")}</p>
          )}
          {registered ? (
            <p role="status" className="flex items-center gap-2 rounded-lg bg-forest px-4 py-3 text-white">
              <Check aria-hidden="true" className="size-5" />
              {t("registered")}
            </p>
          ) : null}
        </article>
      ) : null}

      <section aria-labelledby="pass-today" className="space-y-3">
        <h3 id="pass-today" className="font-title text-2xl">{t("todayTitle")}</h3>
        {today.length === 0 ? (
          <p className="rounded-xl border border-dashed border-forest/30 px-4 py-6 text-center text-muted-foreground">{t("noToday")}</p>
        ) : (
          <ul className="space-y-2">
            {today.map((pass) => (
              <li key={pass.code} className="flex flex-wrap items-center gap-3 rounded-xl border border-forest/20 bg-white px-4 py-3">
                <p className="min-w-0 flex-1">
                  <span className="block font-semibold">{pass.owner}</span>
                  <span className="block text-sm text-muted-foreground">{tripText(t, pass)} · {pass.code}</span>
                </p>
                <button type="button" onClick={() => open(pass)} className={SECONDARY}>{t("open")}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )

  return (
    <BetaTabs
      label={t("tabsLabel")}
      defaultTab={initialPass ? "gate" : "mine"}
      keep
      tabs={[
        { key: "mine", name: t("tabs.mine"), content: mine },
        { key: "gate", name: t("tabs.gate", { count: today.length }), content: gate },
      ]}
    />
  )
}
