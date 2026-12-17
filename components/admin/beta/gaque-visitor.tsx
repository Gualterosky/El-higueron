"use client"

import { useId, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import type { Audience } from "@/lib/clima/ai/tasks"
import {
  bookingAction, explainAction, planAction,
  type BookingView, type PlanView,
} from "@/lib/clima/beta-actions"
import type { GaqueDay } from "@/lib/clima/gaque-view"
import { cn } from "@/lib/utils"
import { Choice, FactList, MoonDrawing, PRIMARY, SECONDARY, Tool } from "./beta-parts"
import { FIELD, GaqueSays, GaqueStatus, useGaque } from "./gaque-parts"

const IDEAS = ["first", "family", "stars", "moon"] as const

/** `day` adds an idea with the day chosen in the page: "sábado 19". */
export function GaquePlan({ day }: { day?: string }) {
  const t = useTranslations("Panel.beta.plan")
  const locale = useLocale()
  const id = useId()
  const [text, setText] = useState("")
  const gaque = useGaque<PlanView>()
  const plan = gaque.data

  return (
    <Tool title={t("title")} text={t("text")}>
      <form
        className="max-w-3xl space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void gaque.run(() => planAction(locale, text))
        }}
      >
        <div>
          <label htmlFor={id} className="mb-2 block font-semibold">{t("label")}</label>
          <textarea id={id} rows={3} maxLength={500} required minLength={3} value={text} placeholder={t("placeholder")} onChange={(event) => setText(event.target.value)} className={FIELD} />
        </div>
        <div className="flex flex-wrap gap-2.5">
          {day && <button type="button" onClick={() => setText(t("ideas.day.text", { day }))} className={SECONDARY}>{t("ideas.day.name", { day })}</button>}
          {IDEAS.map((idea) => (
            <button key={idea} type="button" onClick={() => setText(t(`ideas.${idea}.text`))} className={SECONDARY}>{t(`ideas.${idea}.name`)}</button>
          ))}
        </div>
        <button type="submit" disabled={gaque.disabled || text.trim().length < 3} className={PRIMARY}>{t("submit")}</button>
      </form>

      {plan && !plan.onTopic && <GaqueSays className="max-w-3xl"><p>{t("offTopic")}</p></GaqueSays>}
      {plan?.onTopic && (
        <article className="max-w-4xl rounded-2xl border border-border bg-background p-5 sm:p-8">
          <GaqueSays>
            <h4 className="font-title text-3xl leading-tight">{plan.title}</h4>
            <p>{plan.intro}</p>
          </GaqueSays>
          {plan.facts.length > 0 && (
            <div className="mt-6 rounded-xl bg-beige px-5 py-5">
              <h5 className="mb-3 font-title text-xl text-forest">{t("basis")}</h5>
              <FactList facts={plan.facts} className="sm:grid-cols-4" />
            </div>
          )}
          <ol className="mt-6">
            {plan.steps.map((step, index) => (
              <li key={index} className="flex flex-wrap gap-x-6 gap-y-1 border-t border-border py-4">
                <span className="w-36 shrink-0 font-title text-xl leading-tight text-orange-dark">{step.when}</span>
                <span className="min-w-0 flex-[1_1_18rem]">
                  <strong className="block text-lg font-semibold">{step.title}</strong>
                  <span className="text-muted-foreground">{step.detail}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="rounded-xl bg-[#ffd9a8] px-5 py-4 text-[#3d1d00]"><strong>{t("planB")}:</strong> {plan.planB}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            {plan.wantsCamping && <Link href="/reservas" className={SECONDARY}>{t("book")}</Link>}
            <p className="text-sm text-muted-foreground">{t("note")}</p>
          </div>
        </article>
      )}
      <GaqueStatus {...gaque} />
    </Tool>
  )
}

const AUDIENCE_KEYS: Audience[] = ["kids", "climb", "photo", "firstCamp"]

/** `date` is for a page that already has its own way of choosing the day. */
export function GaqueExplain({ days, date: fixedDate }: { days: GaqueDay[]; date?: string }) {
  const t = useTranslations("Panel.beta.explain")
  const locale = useLocale()
  const [ownDate, setDate] = useState(days[0].date)
  const date = fixedDate ?? ownDate
  const [audience, setAudience] = useState<Audience>("kids")
  // The answer brings the four texts, so changing the person asks nothing again.
  const [texts, setTexts] = useState<Record<string, Record<Audience, string>>>({})
  const gaque = useGaque<Record<Audience, string>>()
  const day = days.find((item) => item.date === date) ?? days[0]

  async function explain() {
    const asked = date
    const data = await gaque.run(() => explainAction(locale, asked))
    if (data) setTexts((current) => ({ ...current, [asked]: data }))
  }

  return (
    <Tool title={t("title")} text={t("text")}>
      {!fixedDate && (
        <div role="group" aria-label={t("day")} className="flex flex-wrap gap-2.5">
          {days.map((item) => <Choice key={item.date} active={item.date === date} onClick={() => setDate(item.date)}>{item.short}</Choice>)}
        </div>
      )}
      <div>
        <p className="mb-2.5 font-semibold">{t("audience")}</p>
        <div className="flex flex-wrap gap-2.5">
          {AUDIENCE_KEYS.map((key) => <Choice key={key} active={key === audience} onClick={() => setAudience(key)}>{t(`audiences.${key}`)}</Choice>)}
        </div>
      </div>
      <article className="max-w-3xl rounded-2xl bg-beige p-5 sm:p-8">
        <div className="mb-4 flex items-center gap-4">
          <MoonDrawing moon={day.moon} label={day.moon.name} className="size-14" />
          <h4 className="font-title text-3xl leading-tight text-forest">{day.long}</h4>
        </div>
        {texts[date] ? <p className="text-lg leading-relaxed">{texts[date][audience]}</p> : <p>{t("empty")}</p>}
        <p className="mt-5 border-t border-[#cdb995] pt-4 text-[15px] text-foreground/80">{day.data}</p>
      </article>
      {!texts[date] && <button type="button" onClick={explain} disabled={gaque.disabled} className={PRIMARY}>{t("submit")}</button>}
      <GaqueStatus {...gaque} />
    </Tool>
  )
}

/** Same limit as the action: after this many messages it is better to use the form. */
const MAX_MESSAGES = 8

export function GaqueBooking() {
  const t = useTranslations("Panel.beta.booking")
  const locale = useLocale()
  const id = useId()
  const [text, setText] = useState("")
  const [chat, setChat] = useState<{ from: "person" | "gaque"; text: string }[]>([])
  const gaque = useGaque<BookingView>()
  const said = chat.filter(({ from }) => from === "person").map((item) => item.text)

  async function send() {
    const message = text.trim()
    const data = await gaque.run(() => bookingAction(locale, [...said, message]))
    // If it fails, the message stays in the field to try again.
    if (!data) return
    setChat((current) => [...current, { from: "person", text: message }, { from: "gaque", text: data.reply }])
    setText("")
  }

  return (
    <Tool title={t("title")} text={t("text")}>
      <div className="flex flex-wrap items-start gap-8">
        <div className="min-w-0 flex-[3_1_22rem] space-y-4">
          <div role="log" className="space-y-4">
            {chat.map((item, index) =>
              item.from === "gaque" ? (
                <GaqueSays key={index}><p>{item.text}</p></GaqueSays>
              ) : (
                <p key={index} className="ml-auto w-fit max-w-[85%] rounded-2xl bg-forest px-5 py-3 text-white">{item.text}</p>
              ),
            )}
          </div>
          {said.length < MAX_MESSAGES && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                void send()
              }}
            >
              <label htmlFor={id} className="block font-semibold">{t("label")}</label>
              <textarea id={id} rows={2} maxLength={300} minLength={3} required value={text} placeholder={t("placeholder")} onChange={(event) => setText(event.target.value)} className={FIELD} />
              <p className="text-sm text-muted-foreground">{t("privacy")}</p>
              <button type="submit" disabled={gaque.disabled || text.trim().length < 3} className={PRIMARY}>{t("send")}</button>
            </form>
          )}
          {chat.length > 0 && (
            <button
              type="button"
              disabled={gaque.pending}
              className={SECONDARY}
              onClick={() => {
                setChat([])
                gaque.reset()
              }}
            >
              {t("restart")}
            </button>
          )}
          <GaqueStatus {...gaque} />
        </div>

        {gaque.data && (
          <aside aria-live="polite" className="min-w-0 flex-[2_1_19rem] rounded-2xl border border-border bg-background p-6">
            <h4 className="font-title text-2xl leading-tight">{t("cardTitle")}</h4>
            <dl className="my-4 border-t border-border">
              {gaque.data.rows.map(({ label, value }) => (
                <div key={label} className="flex justify-between gap-5 border-b border-border py-2.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className={cn("text-right font-semibold", value === t("missing") && "text-orange-dark")}>{value}</dd>
                </div>
              ))}
            </dl>
            {gaque.data.notes.map((note) => <p key={note} className="mb-3 rounded-lg bg-[#ffd9a8] px-4 py-3 text-[#3d1d00]">{note}</p>)}
            {gaque.data.ready && (
              <div className="space-y-4">
                <p>{t("ready")}</p>
                <Link href="/reservas" className={SECONDARY}>{t("openForm")}</Link>
              </div>
            )}
          </aside>
        )}
      </div>
    </Tool>
  )
}
