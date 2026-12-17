"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { createPlaceAction, deletePlaceAction } from "@/lib/beta/content-actions"
import type { PlaceRow } from "@/lib/beta/content-queries"
import { MAX_PLACE_CONTACT_LENGTH, MAX_PLACE_MINUTES, MAX_PLACE_NAME_LENGTH, MAX_PLACE_NOTE_LENGTH, PLACE_CATEGORIES, type PlaceCategory } from "@/lib/beta/content"
import { cn } from "@/lib/utils"
import { Choice, PRIMARY, SECONDARY } from "./beta-parts"
import { FIELD, IdeaError, useIdeaAction } from "./idea-parts"

/** Cerca de aquí: what there is around the park. The team writes each place; nothing is invented. */
export function NearbyPanel({ places }: { places: PlaceRow[] }) {
  const t = useTranslations("Panel.beta.ideas.nearby")
  const { run, pending, error } = useIdeaAction()
  const [filter, setFilter] = useState<PlaceCategory | "all">("all")
  const [category, setCategory] = useState<PlaceCategory>("eat")
  const [name, setName] = useState("")
  const [note, setNote] = useState("")
  const [minutes, setMinutes] = useState("")
  const [contact, setContact] = useState("")

  const shown = places.filter((place) => filter === "all" || place.category === filter)

  async function create(event: React.FormEvent) {
    event.preventDefault()
    const typed = minutes.trim() === "" ? null : Number(minutes)
    const result = await run(() => createPlaceAction({ category, name, note, minutes: typed, contact }))
    if (result?.ok) {
      setName("")
      setNote("")
      setMinutes("")
      setContact("")
    }
  }

  return (
    <div className="space-y-8">
      <div role="group" aria-label={t("filterLabel")} className="flex flex-wrap gap-2">
        <Choice active={filter === "all"} onClick={() => setFilter("all")}>{t("all", { count: places.length })}</Choice>
        {PLACE_CATEGORIES.map((value) => (
          <Choice key={value} active={filter === value} onClick={() => setFilter(value)}>{t(`categories.${value}`)}</Choice>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-forest/30 px-4 py-8 text-center text-muted-foreground">{places.length === 0 ? t("empty") : t("emptyFilter")}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((place) => (
            <li key={place.id} className="flex flex-col gap-3 rounded-xl border border-forest/20 bg-white p-4">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-semibold text-forest">{t(`categories.${place.category}`)}{place.minutes !== null ? ` · ${t("minutes", { count: place.minutes })}` : ""}</p>
                <h4 className="break-words text-lg font-semibold">{place.name}</h4>
                {place.note ? <p className="break-words">{place.note}</p> : null}
                {place.contact ? <p className="break-words text-sm text-muted-foreground">{place.contact}</p> : null}
              </div>
              <button type="button" disabled={pending} onClick={() => void run(() => deletePlaceAction(place.id))} className={cn(SECONDARY, "self-start")}>{t("delete")}</button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={create} className="space-y-4 rounded-xl border border-forest/20 bg-white p-4 sm:p-5">
        <h3 className="font-title text-2xl">{t("addTitle")}</h3>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">{t("categoryLabel")}</legend>
          {PLACE_CATEGORIES.map((value) => (
            <Choice key={value} active={category === value} onClick={() => setCategory(value)}>{t(`categories.${value}`)}</Choice>
          ))}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="place-name" className="text-sm font-semibold">{t("name")}</label>
            <input id="place-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_PLACE_NAME_LENGTH} autoComplete="off" className={FIELD} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="place-minutes" className="text-sm font-semibold">{t("minutesLabel")}</label>
            <input id="place-minutes" type="number" inputMode="numeric" min={1} max={MAX_PLACE_MINUTES} value={minutes} onChange={(event) => setMinutes(event.target.value)} className={cn(FIELD, "tabular-nums")} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="place-note" className="text-sm font-semibold">{t("note")}</label>
            <input id="place-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={MAX_PLACE_NOTE_LENGTH} autoComplete="off" className={FIELD} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="place-contact" className="text-sm font-semibold">{t("contact")}</label>
            <input id="place-contact" value={contact} onChange={(event) => setContact(event.target.value)} maxLength={MAX_PLACE_CONTACT_LENGTH} autoComplete="off" className={FIELD} />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{t("permission")}</p>
        <IdeaError error={error} />
        <button type="submit" disabled={pending || name.trim().length < 2} className={PRIMARY}>{t("add")}</button>
      </form>
    </div>
  )
}
