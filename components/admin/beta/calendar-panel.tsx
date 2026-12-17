"use client"

import { useMemo, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { dayLabel, weekdayKey, WEEKDAY_KEYS } from "@/lib/beta/dates"
import { movementsOn, nightLevel, parkingFree, type CalendarReservation, type NightLevel } from "@/lib/beta/logistics"
import type { CalendarData } from "@/lib/beta/ops-queries"
import { cn } from "@/lib/utils"
import { FOCUS } from "./beta-parts"

const LEVEL_STYLE: Record<NightLevel, string> = {
  unknown: "bg-white",
  free: "bg-[#dcebd0]",
  few: "bg-[#f6e3a8]",
  almost: "bg-[#f5c9a0]",
  full: "bg-[#d9d4c7]",
}

function People({ rows, empty }: { rows: CalendarReservation[]; empty: string }) {
  const t = useTranslations("Panel.beta.ideas.calendar")
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.id} className="rounded-lg border border-forest/20 bg-white px-3 py-2">
          <p className="break-words font-semibold">{row.name}</p>
          <p className="break-words text-sm text-muted-foreground">
            {t("people", { count: row.people })}
            {row.tents > 0 ? ` · ${t("tents", { count: row.tents })}` : ""} · {t(`status.${row.status === "confirmed" ? "confirmed" : "pending"}`)} · {row.contact}
          </p>
        </li>
      ))}
    </ul>
  )
}

/** Calendario de cupos: the next 60 nights of the camping, and who arrives, leaves and sleeps each day. */
export function CalendarPanel({ nights, reservations, vehicles, parkingCapacity }: CalendarData) {
  const t = useTranslations("Panel.beta.ideas.calendar")
  const common = useTranslations("Panel.beta.ideas.common")
  const locale = useLocale()
  const [selected, setSelected] = useState(nights[0]?.date ?? "")

  // Weeks start on Sunday; the blanks before the first day keep every date under its weekday.
  const leading = nights.length ? WEEKDAY_KEYS.indexOf(weekdayKey(nights[0].date)) : 0
  const night = nights.find((row) => row.date === selected)
  const day = useMemo(() => movementsOn(reservations, selected), [reservations, selected])
  const dayVehicles = vehicles.filter((vehicle) => vehicle.date === selected)
  const parkingLeft = parkingFree(parkingCapacity, dayVehicles)

  if (!night) return null
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <section aria-labelledby="calendar-grid" className="space-y-4">
        <h3 id="calendar-grid" className="sr-only">{t("gridTitle")}</h3>
        {night.capacity === null ? <p role="status" className="rounded-xl bg-[#ffd9a8] px-4 py-3 text-[#3d1d00]">{t("noCapacity")}</p> : null}
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAY_KEYS.map((key) => (
            <span key={key} aria-hidden="true" className="text-center text-xs font-semibold text-muted-foreground">{common(`weekdays.${key}`)}</span>
          ))}
          {Array.from({ length: leading }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
          {nights.map((row) => {
            const level = nightLevel(row.remaining, row.capacity)
            const first = row.date.endsWith("-01") || row.date === nights[0].date
            return (
              <button
                key={row.date}
                type="button"
                aria-pressed={row.date === selected}
                aria-label={t("cellLabel", { date: dayLabel(row.date, locale), booked: row.booked, level: t(`levels.${level}`) })}
                onClick={() => setSelected(row.date)}
                className={cn("grid min-h-14 content-center justify-items-center rounded-lg border-2 border-transparent px-0.5 py-1 text-forest", LEVEL_STYLE[level], row.date === selected && "border-forest ring-2 ring-forest", FOCUS)}
              >
                {first ? <span className="text-[10px] font-semibold leading-none opacity-70">{row.date.slice(5, 7)}/{row.date.slice(2, 4)}</span> : null}
                <span className="text-lg font-semibold leading-none tabular-nums">{row.date.slice(8)}</span>
                <span className="text-xs tabular-nums">{row.remaining === null ? "–" : row.remaining <= 0 ? t("fullShort") : row.remaining}</span>
              </button>
            )
          })}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {(["free", "few", "almost", "full"] as const).map((level) => (
            <li key={level} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-3.5 rounded-sm border border-forest/30", LEVEL_STYLE[level])} />
              {t(`levels.${level}`)}
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t("gridHint")}</p>
      </section>

      <aside aria-live="polite" aria-labelledby="calendar-day" className="space-y-5 rounded-xl border border-forest/20 bg-white p-4 sm:p-5">
        <h3 id="calendar-day" className="font-title text-2xl">{common(`weekdays.${weekdayKey(selected)}`)} {dayLabel(selected, locale)}</h3>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
          <div>
            <dt className="text-sm text-muted-foreground">{t("booked")}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{night.booked}{night.capacity === null ? "" : ` / ${night.capacity}`}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{t("remaining")}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{night.remaining === null ? "–" : Math.max(0, night.remaining)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{t("tentsHeld")}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{night.bookedTents}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{t("carsExpected")}</dt>
            <dd className="text-2xl font-semibold tabular-nums">
              {dayVehicles.filter((vehicle) => vehicle.kind === "car").length}
              {parkingLeft === null ? "" : <span className="text-base font-normal text-muted-foreground"> · {t("parkingLeft", { count: parkingLeft })}</span>}
            </dd>
          </div>
        </dl>
        <div className="space-y-2">
          <h4 className="font-semibold">{t("arriving", { count: day.arriving.length })}</h4>
          <People rows={day.arriving} empty={t("nobody")} />
        </div>
        <div className="space-y-2">
          <h4 className="font-semibold">{t("leaving", { count: day.leaving.length })}</h4>
          <People rows={day.leaving} empty={t("nobody")} />
        </div>
        <div className="space-y-2">
          <h4 className="font-semibold">{t("sleeping", { count: day.sleeping.length })}</h4>
          <People rows={day.sleeping} empty={t("nobody")} />
        </div>
      </aside>
    </div>
  )
}
