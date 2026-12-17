"use client"

import { useMemo } from "react"
import { CalendarDays, MapPin, Phone, UsersRound } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { answerJoinAction, cancelJoinAction, joinPlanAction } from "@/lib/beta/actions"
import { dayLabel, weekdayKey } from "@/lib/beta/dates"
import type { JoinRow, PlanCard } from "@/lib/beta/queries"
import { cn } from "@/lib/utils"
import { BetaTabs, PRIMARY, SECONDARY } from "./beta-parts"
import { IdeaError, useIdeaAction } from "./idea-parts"

type Props = { plans: PlanCard[]; joins: JoinRow[]; today: string }

/** ¿Quién va?: the open plans of Comunidad by day, with a way to ask to join them. */
export function WhoGoesPanel({ plans, joins, today }: Props) {
  const t = useTranslations("Panel.beta.ideas.who")
  const locale = useLocale()
  const { run, pending, error } = useIdeaAction()

  const days = useMemo(() => {
    const byDay = new Map<string, PlanCard[]>()
    for (const plan of plans) byDay.set(plan.eventDate, [...(byDay.get(plan.eventDate) ?? []), plan])
    return [...byDay.entries()]
  }, [plans])
  const waiting = joins.filter((join) => join.status === "pending")

  const planName = (postId: string) => {
    const plan = plans.find((item) => item.id === postId)
    return plan ? t("planName", { activity: t(`activities.${plan.activity}`), author: plan.authorName, date: dayLabel(plan.eventDate, locale) }) : postId
  }

  const daysView = (
    <div className="space-y-8">
      <IdeaError error={error} />
      {days.length === 0 ? (
        <p className="rounded-xl border border-dashed border-forest/30 px-4 py-8 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        days.map(([date, items]) => (
          <section key={date} aria-labelledby={`day-${date}`} className="space-y-3">
            <h3 id={`day-${date}`} className="flex flex-wrap items-baseline gap-x-3 font-title text-2xl">
              <CalendarDays aria-hidden="true" className="size-5 self-center text-forest" />
              {t(`weekdays.${weekdayKey(date)}`)}
              <span className="font-sans text-base text-muted-foreground tabular-nums">{dayLabel(date, locale)}{date === today ? ` · ${t("today")}` : ""}</span>
            </h3>
            <ul className="grid gap-3 md:grid-cols-2">
              {items.map((plan) => (
                <PlanItem key={plan.id} plan={plan} pending={pending} onJoin={() => void run(() => joinPlanAction(plan.id))} onCancel={() => void run(() => cancelJoinAction(plan.id))} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )

  const requests = (
    <div className="space-y-4">
      <p className="max-w-2xl text-muted-foreground">{t("requestsText")}</p>
      <IdeaError error={error} />
      {waiting.length === 0 ? (
        <p className="rounded-xl border border-dashed border-forest/30 px-4 py-8 text-center text-muted-foreground">{t("noRequests")}</p>
      ) : (
        <ul className="space-y-3">
          {waiting.map((join) => (
            <li key={`${join.postId}-${join.userId}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-forest/20 bg-white px-4 py-3">
              <p className="min-w-0 flex-1">
                <span className="block font-semibold">{t("asks", { name: join.userName })}</span>
                <span className="block text-sm text-muted-foreground">{planName(join.postId)}</span>
              </p>
              <button type="button" disabled={pending} className={SECONDARY} onClick={() => void run(() => answerJoinAction({ postId: join.postId, userId: join.userId, answer: "declined" }))}>
                {t("decline")}
              </button>
              <button type="button" disabled={pending} className={cn(PRIMARY, "min-h-11 px-4 text-sm")} onClick={() => void run(() => answerJoinAction({ postId: join.postId, userId: join.userId, answer: "accepted" }))}>
                {t("accept")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  return (
    <BetaTabs
      label={t("tabsLabel")}
      defaultTab="days"
      tabs={[
        { key: "days", name: t("tabs.days"), content: daysView },
        { key: "requests", name: t("tabs.requests", { count: waiting.length }), content: requests },
      ]}
    />
  )
}

function PlanItem({ plan, pending, onJoin, onCancel }: { plan: PlanCard; pending: boolean; onJoin: () => void; onCancel: () => void }) {
  const t = useTranslations("Panel.beta.ideas.who")
  const spots = plan.maxParticipants === null ? null : Math.max(0, plan.maxParticipants - plan.accepted)
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-forest/20 bg-white p-4">
      <div className="space-y-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-forest px-2 py-1 text-sm font-semibold text-white">{t(`activities.${plan.activity}`)}</span>
          {plan.level ? <span className="rounded-lg bg-beige px-2 py-1 text-sm font-semibold text-forest">{t(`levels.${plan.level}`)}</span> : null}
          {plan.gradeDetail ? <span className="text-sm text-muted-foreground">{plan.gradeDetail}</span> : null}
        </p>
        <p className="text-lg font-semibold">{plan.authorName}</p>
        {plan.locationText ? (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin aria-hidden="true" className="size-4 shrink-0" />
            {plan.locationText}
          </p>
        ) : null}
        {plan.notes ? <p className="whitespace-pre-line break-words text-base">{plan.notes}</p> : null}
      </div>

      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <UsersRound aria-hidden="true" className="size-4 shrink-0" />
        {spots === null ? t("joined", { count: plan.accepted }) : t("spots", { joined: plan.accepted, left: spots })}
      </p>

      <div className="mt-auto space-y-2">
        {plan.myStatus === null ? (
          <button type="button" disabled={pending || spots === 0} onClick={onJoin} className={cn(PRIMARY, "w-full")}>
            {spots === 0 ? t("full") : t("join")}
          </button>
        ) : plan.myStatus === "pending" ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-sm font-semibold text-forest">{t("sent")}</p>
            <button type="button" disabled={pending} onClick={onCancel} className={SECONDARY}>{t("cancel")}</button>
          </div>
        ) : plan.myStatus === "accepted" ? (
          <p className="flex items-start gap-2 rounded-lg bg-forest px-3 py-2 text-white">
            <Phone aria-hidden="true" className="mt-1 size-4 shrink-0" />
            <span>
              <span className="block text-sm">{t("accepted")}</span>
              <span className="block break-words font-semibold">{plan.contact ?? t("noContact")}</span>
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{t("declined")}</p>
        )}
      </div>
    </li>
  )
}
