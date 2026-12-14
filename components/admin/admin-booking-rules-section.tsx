"use client"

import { useState, useTransition, type FormEvent } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { runAction } from "@/lib/client/run-action"
import { MAX_ADVANCE_DAYS, MAX_NIGHTS } from "@/lib/reservas/pricing"
import { GROUP_PENDING_HOURS_OPTIONS, type BookingRules } from "@/lib/reservas/types"
import { setGroupBookingRulesAction } from "@/lib/site-settings/actions"

type Rules = Pick<BookingRules, "maxOnlineNights" | "maxAdvanceDays" | "groupSize" | "groupPendingHours">

/** Web limits of the camping form: most nights, days ahead and the group rule (section 32.4). */
export function AdminBookingRulesSection({ initialRules }: { initialRules: Rules }) {
  const t = useTranslations("Panel.content.bookingRules")
  const toDraft = (rules: Rules) => ({
    nights: String(rules.maxOnlineNights),
    advanceDays: String(rules.maxAdvanceDays),
    groupSize: rules.groupSize === null ? "" : String(rules.groupSize),
    groupHours: rules.groupPendingHours === null ? "" : String(rules.groupPendingHours),
  })
  const [draft, setDraft] = useState(() => toDraft(initialRules))
  const [saved, setSaved] = useState(draft)
  const [message, setMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const rules: Rules = {
      maxOnlineNights: Number(draft.nights),
      maxAdvanceDays: Number(draft.advanceDays),
      groupSize: draft.groupSize === "" ? null : Number(draft.groupSize),
      groupPendingHours: draft.groupHours === "" ? null : Number(draft.groupHours),
    }
    setMessage(null)
    startTransition(async () => {
      const result = await runAction(() => setGroupBookingRulesAction(rules))
      if (result.ok) {
        setSaved(draft)
        setMessage(t("saved"))
      } else {
        setMessage(t(result.error === "unauthorized" ? "unauthorized" : result.error === "invalid" ? "invalid" : "failed"))
      }
    })
  }

  return (
    <section className="space-y-3 rounded-xl border border-forest/20 bg-forest/5 p-5">
      <div>
        <h3 className="text-lg font-semibold text-forest">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          {t("nights")}
          <Input
            type="number"
            min={1}
            max={MAX_NIGHTS}
            required
            value={draft.nights}
            onChange={(event) => setDraft({ ...draft, nights: event.target.value })}
            className="bg-white"
          />
          <span className="block text-xs text-muted-foreground">{t("nightsHint")}</span>
        </label>
        <label className="space-y-1 text-sm">
          {t("advanceDays")}
          <Input
            type="number"
            min={1}
            max={MAX_ADVANCE_DAYS}
            required
            value={draft.advanceDays}
            onChange={(event) => setDraft({ ...draft, advanceDays: event.target.value })}
            className="bg-white"
          />
          <span className="block text-xs text-muted-foreground">{t("advanceDaysHint")}</span>
        </label>
        <label className="space-y-1 text-sm">
          {t("groupSize")}
          <Input
            type="number"
            min={2}
            max={500}
            placeholder={t("off")}
            value={draft.groupSize}
            onChange={(event) => setDraft({ ...draft, groupSize: event.target.value })}
            className="bg-white"
          />
          <span className="block text-xs text-muted-foreground">{t("groupSizeHint")}</span>
        </label>
        <label className="space-y-1 text-sm">
          {t("groupHours")}
          <select
            value={draft.groupHours}
            onChange={(event) => setDraft({ ...draft, groupHours: event.target.value })}
            className="block h-9 w-full rounded-md border bg-white px-3"
          >
            <option value="">{t("likeOthers")}</option>
            {GROUP_PENDING_HOURS_OPTIONS.map((hours) => (
              <option key={hours} value={hours}>
                {t("hours", { hours })}
              </option>
            ))}
          </select>
          <span className="block text-xs text-muted-foreground">{t("groupHoursHint")}</span>
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={isPending || !changed}>
            {t("save")}
          </Button>
        </div>
      </form>
      <p role="status" className="text-sm text-forest empty:hidden">
        {message}
      </p>
    </section>
  )
}
