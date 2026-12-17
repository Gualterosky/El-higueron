"use client"

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { createMingaAction, deleteMingaAction, joinMingaAction, leaveMingaAction, setAttendanceAction } from "@/lib/beta/content-actions"
import type { MingaData } from "@/lib/beta/content-queries"
import { dayLabel } from "@/lib/beta/dates"
import { MAX_MINGA_CAPACITY, MAX_MINGA_HOURS, MAX_NOTES_LENGTH, MAX_TITLE_LENGTH, spotsLeft } from "@/lib/beta/minga"
import { cn } from "@/lib/utils"
import { FOCUS, PRIMARY, SECONDARY } from "./beta-parts"
import { FIELD, IdeaError, useIdeaAction } from "./idea-parts"

type Props = MingaData & { today: string }

/** Mingas del lugar: work days of volunteers; the team marks who came and their hours add up. */
export function MingaPanel({ mingas, board, today }: Props) {
  const t = useTranslations("Panel.beta.ideas.minga")
  const locale = useLocale()
  const { run, pending, error } = useIdeaAction()

  const [title, setTitle] = useState("")
  const [date, setDate] = useState(today)
  const [time, setTime] = useState("08:00")
  const [hours, setHours] = useState("3")
  const [capacity, setCapacity] = useState("8")
  const [notes, setNotes] = useState("")

  async function create(event: React.FormEvent) {
    event.preventDefault()
    const result = await run(() => createMingaAction({ title, notes, date, startTime: time, hours: Number(hours), capacity: Number(capacity) }))
    if (result?.ok) {
      setTitle("")
      setNotes("")
    }
  }

  const upcoming = mingas.filter((minga) => minga.date >= today)
  const past = mingas.filter((minga) => minga.date < today).reverse()

  const card = (minga: (typeof mingas)[number], isPast: boolean) => {
    const left = spotsLeft(minga.capacity, minga.joined.length)
    return (
      <li key={minga.id} className="space-y-3 rounded-xl border border-forest/20 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h4 className="break-words text-lg font-semibold">{minga.title}</h4>
            <p className="text-sm text-muted-foreground tabular-nums">
              {dayLabel(minga.date, locale)} · {minga.startTime} · {t("hoursShort", { count: minga.hours })} · {t("spots", { left, capacity: minga.capacity })}
            </p>
            {minga.notes ? <p className="whitespace-pre-line break-words">{minga.notes}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {!isPast ? (
              minga.mine ? (
                <button type="button" disabled={pending} onClick={() => void run(() => leaveMingaAction(minga.id))} className={SECONDARY}>{t("leave")}</button>
              ) : (
                <button type="button" disabled={pending || left === 0} onClick={() => void run(() => joinMingaAction(minga.id))} className={PRIMARY}>{left === 0 ? t("full") : t("join")}</button>
              )
            ) : null}
            <button type="button" disabled={pending} onClick={() => void run(() => deleteMingaAction(minga.id))} className={SECONDARY}>{t("delete")}</button>
          </div>
        </div>
        {minga.joined.length > 0 ? (
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-semibold">{t("signedUp", { count: minga.joined.length })}</legend>
            <ul className="space-y-1">
              {minga.joined.map((join) => (
                <li key={join.userId}>
                  <label className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-beige/50")}>
                    <input type="checkbox" checked={join.attended} disabled={pending} onChange={(event) => void run(() => setAttendanceAction({ mingaId: minga.id, userId: join.userId, attended: event.target.checked }))} className={cn("size-5 accent-[#2d5a3d]", FOCUS)} />
                    <span className="break-words">{join.name}</span>
                    <span className="text-sm text-muted-foreground">{join.attended ? t("came") : t("markCame")}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : null}
      </li>
    )
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="minga-upcoming" className="space-y-3">
        <h3 id="minga-upcoming" className="font-title text-2xl">{t("upcoming")}</h3>
        {upcoming.length === 0 ? <p className="rounded-xl border border-dashed border-forest/30 px-4 py-6 text-center text-muted-foreground">{t("none")}</p> : <ul className="space-y-3">{upcoming.map((minga) => card(minga, false))}</ul>}
      </section>

      <form onSubmit={create} className="space-y-4 rounded-xl border border-forest/20 bg-white p-4 sm:p-5">
        <h3 className="font-title text-2xl">{t("newTitle")}</h3>
        <div className="space-y-1.5">
          <label htmlFor="minga-title" className="text-sm font-semibold">{t("titleLabel")}</label>
          <input id="minga-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={MAX_TITLE_LENGTH} autoComplete="off" className={FIELD} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <label htmlFor="minga-date" className="text-sm font-semibold">{t("date")}</label>
            <input id="minga-date" type="date" min={today} value={date} onChange={(event) => setDate(event.target.value)} className={FIELD} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="minga-time" className="text-sm font-semibold">{t("time")}</label>
            <input id="minga-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} className={FIELD} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="minga-hours" className="text-sm font-semibold">{t("hours")}</label>
            <input id="minga-hours" type="number" inputMode="numeric" min={1} max={MAX_MINGA_HOURS} value={hours} onChange={(event) => setHours(event.target.value)} className={cn(FIELD, "tabular-nums")} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="minga-capacity" className="text-sm font-semibold">{t("capacity")}</label>
            <input id="minga-capacity" type="number" inputMode="numeric" min={1} max={MAX_MINGA_CAPACITY} value={capacity} onChange={(event) => setCapacity(event.target.value)} className={cn(FIELD, "tabular-nums")} />
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="minga-notes" className="text-sm font-semibold">{t("notes")}</label>
          <textarea id="minga-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={MAX_NOTES_LENGTH} rows={2} className={FIELD} />
        </div>
        <IdeaError error={error} />
        <button type="submit" disabled={pending || title.trim().length < 3 || !time} className={PRIMARY}>{t("create")}</button>
      </form>

      <section aria-labelledby="minga-board" className="space-y-3">
        <h3 id="minga-board" className="font-title text-2xl">{t("boardTitle")}</h3>
        <p className="max-w-2xl text-muted-foreground">{t("boardText")}</p>
        {board.length === 0 ? (
          <p className="rounded-xl border border-dashed border-forest/30 px-4 py-6 text-center text-muted-foreground">{t("boardEmpty")}</p>
        ) : (
          <ol className="space-y-2">
            {board.map((row) => (
              <li key={row.userId} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-forest/20 bg-white px-4 py-3">
                <span className="break-words font-semibold">{row.name}</span>
                <span className="tabular-nums text-muted-foreground">{t("boardRow", { hours: row.hours, mingas: row.mingas })}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {past.length > 0 ? (
        <section aria-labelledby="minga-past" className="space-y-3">
          <h3 id="minga-past" className="font-title text-2xl">{t("past")}</h3>
          <ul className="space-y-3">{past.map((minga) => card(minga, true))}</ul>
        </section>
      ) : null}
    </div>
  )
}
