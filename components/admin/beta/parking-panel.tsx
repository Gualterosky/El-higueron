"use client"

import { useState } from "react"
import { Bike, Car, X } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { dayLabel, weekdayKey } from "@/lib/beta/dates"
import { MAX_LABEL_LENGTH, MAX_NOTE_LENGTH, MAX_PARKING_CAPACITY, PARKING_KINDS, parkingFree, type ParkingKind } from "@/lib/beta/logistics"
import { addVehicleAction, removeVehicleAction, setParkingCapacityAction } from "@/lib/beta/ops-actions"
import type { ParkingVehicle } from "@/lib/beta/ops-queries"
import { cn } from "@/lib/utils"
import { Choice, FOCUS, PRIMARY, SECONDARY } from "./beta-parts"
import { FIELD, IdeaError, useIdeaAction } from "./idea-parts"

type Props = { capacity: number | null; days: string[]; vehicles: ParkingVehicle[] }

/** Cupos de carro: the parking lot day by day, for the team's logistics. */
export function ParkingPanel({ capacity, days, vehicles }: Props) {
  const t = useTranslations("Panel.beta.ideas.parking")
  const common = useTranslations("Panel.beta.ideas.common")
  const locale = useLocale()
  const { run, pending, error } = useIdeaAction()

  const [day, setDay] = useState(days[0])
  const [kind, setKind] = useState<ParkingKind>("car")
  const [label, setLabel] = useState("")
  const [notes, setNotes] = useState("")
  const [capacityText, setCapacityText] = useState(capacity === null ? "" : String(capacity))

  const ofDay = (date: string) => vehicles.filter((vehicle) => vehicle.date === date)
  const today = ofDay(day)
  const cars = today.filter((vehicle) => vehicle.kind === "car").length
  const free = parkingFree(capacity, today)

  async function add(event: React.FormEvent) {
    event.preventDefault()
    const result = await run(() => addVehicleAction({ date: day, kind, label, notes }))
    if (result?.ok) {
      setLabel("")
      setNotes("")
    }
  }

  function saveCapacity(event: React.FormEvent) {
    event.preventDefault()
    void run(() => setParkingCapacityAction(Number(capacityText)))
  }

  return (
    <div className="space-y-8">
      <div role="group" aria-label={t("daysLabel")} className="flex flex-wrap gap-2">
        {days.map((date) => {
          const count = ofDay(date).filter((vehicle) => vehicle.kind === "car").length
          return (
            <Choice key={date} active={day === date} onClick={() => setDay(date)}>
              <span className="block text-xs font-normal opacity-80">{common(`weekdays.${weekdayKey(date)}`)}</span>
              <span className="block tabular-nums">{dayLabel(date, locale).slice(0, 5)}</span>
              <span className="block text-xs tabular-nums">{t("carsShort", { count })}</span>
            </Choice>
          )
        })}
      </div>

      <section aria-labelledby="parking-day" className="space-y-4">
        <h3 id="parking-day" className="font-title text-3xl leading-tight">{dayLabel(day, locale)}</h3>
        {capacity === null ? (
          <p role="status" className="rounded-xl bg-[#ffd9a8] px-4 py-3 text-[#3d1d00]">{t("noCapacity")}</p>
        ) : (
          <>
            <p aria-live="polite" className="text-xl font-semibold tabular-nums">
              {free !== null && free < 0 ? t("over", { count: -free }) : t("free", { free: free ?? 0, capacity })}
            </p>
            <ul aria-hidden="true" className="flex flex-wrap gap-1.5">
              {Array.from({ length: Math.max(capacity, cars) }, (_, index) => (
                <li key={index} className={cn("grid size-9 place-items-center rounded-md border-2", index >= capacity ? "border-orange-dark bg-orange text-white" : index < cars ? "border-forest bg-forest text-white" : "border-forest/40 bg-white")}>
                  {index < cars ? <Car className="size-5" /> : null}
                </li>
              ))}
            </ul>
          </>
        )}

        {today.length === 0 ? (
          <p className="rounded-xl border border-dashed border-forest/30 px-4 py-6 text-center text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="space-y-2">
            {today.map((vehicle) => (
              <li key={vehicle.id} className="flex items-center gap-3 rounded-xl border border-forest/20 bg-white px-4 py-3">
                {vehicle.kind === "car" ? <Car aria-hidden="true" className="size-5 shrink-0 text-forest" /> : <Bike aria-hidden="true" className="size-5 shrink-0 text-forest" />}
                <p className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{vehicle.label}</span>
                  <span className="block break-words text-sm text-muted-foreground">{t(`kinds.${vehicle.kind}`)}{vehicle.notes ? ` · ${vehicle.notes}` : ""}</span>
                </p>
                <button type="button" disabled={pending} onClick={() => void run(() => removeVehicleAction(vehicle.id))} aria-label={t("remove", { label: vehicle.label })} className={cn("grid size-11 place-items-center rounded-lg border border-forest/35 bg-white text-forest hover:bg-beige/50 disabled:opacity-60", FOCUS)}>
                  <X aria-hidden="true" className="size-5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={add} className="space-y-4 rounded-xl border border-forest/20 bg-white p-4 sm:p-5">
        <h3 className="font-title text-2xl">{t("addTitle", { date: dayLabel(day, locale) })}</h3>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">{t("kindLabel")}</legend>
          {PARKING_KINDS.map((value) => (
            <Choice key={value} active={kind === value} onClick={() => setKind(value)}>{t(`kinds.${value}`)}</Choice>
          ))}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="parking-label" className="text-sm font-semibold">{t("label")}</label>
            <input id="parking-label" value={label} onChange={(event) => setLabel(event.target.value)} maxLength={MAX_LABEL_LENGTH} autoComplete="off" className={FIELD} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="parking-notes" className="text-sm font-semibold">{t("notes")}</label>
            <input id="parking-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={MAX_NOTE_LENGTH} autoComplete="off" className={FIELD} />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{t("noPlates")}</p>
        <IdeaError error={error} />
        <button type="submit" disabled={pending || label.trim() === ""} className={PRIMARY}>{t("add")}</button>
      </form>

      <form onSubmit={saveCapacity} className="flex flex-wrap items-end gap-3 rounded-xl border border-forest/20 bg-white p-4">
        <div className="min-w-48 space-y-1.5">
          <label htmlFor="parking-capacity" className="text-sm font-semibold">{t("capacityLabel")}</label>
          <input id="parking-capacity" type="number" inputMode="numeric" min={0} max={MAX_PARKING_CAPACITY} value={capacityText} onChange={(event) => setCapacityText(event.target.value)} className={cn(FIELD, "tabular-nums")} />
        </div>
        <button type="submit" disabled={pending || capacityText.trim() === ""} className={SECONDARY}>{t("saveCapacity")}</button>
        <p className="basis-full text-sm text-muted-foreground">{t("capacityHint")}</p>
      </form>
    </div>
  )
}
