"use client"

import { useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { saveObservationAction } from "@/lib/clima/beta-actions"
import { OBSERVATIONS, type Observation } from "@/lib/clima/types"
import type { NightCheck, TeamNight } from "@/lib/clima/view"
import { runAction } from "@/lib/client/run-action"
import { cn } from "@/lib/utils"
import { Choice, SECONDARY, Tool } from "./beta-parts"

export type TeamData = {
  nights: TeamNight[]
  checks: NightCheck[]
  yesterday: { date: string; label: string; observed: Observation[] }
}

const CHECK: Record<NightCheck["result"], string> = {
  hit: "border-forest bg-forest text-white",
  miss: "border-dashed border-orange-dark bg-white text-orange-dark",
  pending: "border-border bg-white text-muted-foreground",
}

export function WeatherTeam({ team }: { team: TeamData }) {
  const t = useTranslations("Panel.beta.team")
  const [observed, setObserved] = useState<Observation[]>(team.yesterday.observed)
  const [saving, startSaving] = useTransition()
  const compared = team.checks.filter(({ result }) => result !== "pending")

  function toggle(tag: Observation) {
    setObserved((current) => {
      if (current.includes(tag)) return current.filter((item) => item !== tag)
      // It rained or it did not: one takes the other out.
      const opposite = tag === "rain" ? "dry" : tag === "dry" ? "rain" : null
      return [...current.filter((item) => item !== opposite), tag]
    })
  }

  function save() {
    startSaving(async () => {
      const result = await runAction(() => saveObservationAction(team.yesterday.date, observed))
      if (result.ok) toast.success(t("saved"))
      else toast.error(t("saveError"))
    })
  }

  return (
    <div className="space-y-12">
      <Tool title={t("title")} text={t("text")}>
        {team.nights.length === 0 ? (
          <p className="rounded-xl bg-beige/50 px-5 py-4">{t("empty")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("night")}</TableHead>
                <TableHead>{t("people")}</TableHead>
                <TableHead>{t("min")}</TableHead>
                <TableHead>{t("rain")}</TableHead>
                <TableHead>{t("prepareTitle")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {team.nights.map(({ date, label, people, min, rain, prepare }) => (
                <TableRow key={date}>
                  <TableCell className="font-semibold">{label}</TableCell>
                  <TableCell className="tabular-nums">{people}</TableCell>
                  <TableCell className="tabular-nums">{min}</TableCell>
                  <TableCell className="tabular-nums">{rain}</TableCell>
                  <TableCell className="min-w-60 whitespace-normal">{prepare}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Tool>

      <Tool title={t("observeTitle", { day: team.yesterday.label })} text={t("observeText")}>
        <div className="flex flex-wrap gap-2.5">
          {OBSERVATIONS.map((tag) => (
            <Choice key={tag} active={observed.includes(tag)} onClick={() => toggle(tag)}>{t(`observations.${tag}`)}</Choice>
          ))}
        </div>
        <button type="button" onClick={save} disabled={saving || observed.length === 0} className={SECONDARY}>{t("save")}</button>
      </Tool>

      <Tool
        title={t("hits", { hits: compared.filter(({ result }) => result === "hit").length, total: compared.length })}
        text={t("hitsText")}
      >
        {team.checks.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {team.checks.map(({ date, label, result }) => (
              <li key={date} className={cn("rounded-lg border-2 px-3 py-2 text-sm", CHECK[result])}>
                <span className="block font-semibold">{label}</span>
                {t(result)}
              </li>
            ))}
          </ul>
        )}
      </Tool>
    </div>
  )
}
