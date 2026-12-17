"use client"

import { useState } from "react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { MountainSilhouette } from "@/components/mountain-silhouette"
import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import type { Activity } from "@/lib/clima/types"
import type { DayView, WeatherView } from "@/lib/clima/view"
import { Choice, FactList, FOCUS, MoonDrawing, RatingTag, SECONDARY, WeatherIcon } from "./beta-parts"

/** Parts of the weather without AI, used by "Clima y cielo" and by the page that joins both. */

export function HeroSection({ headline, photo, children }: { headline: string; photo: string; children?: React.ReactNode }) {
  const t = useTranslations("Panel.beta.weather")
  return (
    <section className="relative isolate flex min-h-[24rem] items-start overflow-clip text-white">
      <Image src={photo} alt={t("heroAlt")} fill priority sizes="(min-width: 1024px) 70vw, 100vw" className="-z-20 object-cover object-[center_35%]" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-[#0e2415]/75 via-[#0e2415]/55 to-[#0e2415]/10" />
      <div className={cn("max-w-3xl px-5 pb-40 pt-10 sm:px-8 sm:pt-12", children && "pb-48 sm:pb-64")}>
        <h3 className="font-title text-4xl leading-[1.08] text-balance sm:text-5xl">{t("heroTitle")}</h3>
        <p className="mt-4 font-subtitle text-lg leading-relaxed sm:text-xl">{headline}</p>
        {children}
      </div>
      <MountainSilhouette variant="hero" />
    </section>
  )
}

/** The days to choose from and, below, the detail of the chosen one. */
export function WeekSection({ view, dayIndex, onDay, children }: {
  view: WeatherView
  dayIndex: number
  onDay: (index: number) => void
  children?: React.ReactNode
}) {
  const t = useTranslations("Panel.beta.weather")
  const tRatings = useTranslations("Panel.beta.ratings")
  const [activity, setActivity] = useState<Activity>("climb")
  const day = view.days[dayIndex]
  return (
    <section className="px-5 pb-12 pt-8 sm:px-8">
      <h3 className="font-title text-3xl leading-tight">{t("choose")}</h3>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {view.activities.map(({ key, name }) => (
          <Choice key={key} active={key === activity} onClick={() => setActivity(key)}>{name}</Choice>
        ))}
      </div>

      <div role="group" aria-label={t("chooseDay")} className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(6.6rem,1fr))] gap-2">
        {view.days.map((item, index) => {
          const rating = item.ratings.find((entry) => entry.activity === activity)
          const active = index === dayIndex
          return (
            <button
              key={item.date}
              type="button"
              aria-pressed={active}
              onClick={() => onDay(index)}
              className={cn(
                "flex flex-col items-center gap-2 rounded-xl border-2 px-1.5 pb-1.5 pt-3.5 motion-safe:transition-colors",
                FOCUS,
                active ? "border-forest bg-beige" : "border-border/70 bg-white hover:bg-beige/40",
              )}
            >
              <span className="text-[15px] font-semibold">{item.weekdayShort} {item.number}</span>
              <WeatherIcon name={item.icon} className="size-9 text-forest" />
              <span className="text-[15px] tabular-nums">{item.max} / {item.min}</span>
              {rating ? (
                <RatingTag rating={rating.rating} className="min-h-11 w-full px-1 text-[13px]">{rating.label}</RatingTag>
              ) : (
                <span className="flex min-h-11 items-center text-[13px] text-muted-foreground">{tRatings("past")}</span>
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-8 flex flex-wrap items-start gap-x-12 gap-y-7" aria-live="polite">
        <div className="min-w-0 flex-[1_1_15rem]">
          <h4 className="font-title text-3xl leading-tight">{day.long}</h4>
          <p className="mb-5 mt-1.5 text-muted-foreground">{day.summary}</p>
          <FactList facts={day.facts} />
        </div>
        <ul className="min-w-0 flex-[999_1_30rem] border-t border-border">
          {day.ratings.map(({ activity: key, name, rating, label, reason }) => (
            <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border py-3.5">
              <span className="w-44 font-title text-xl leading-tight">{name}</span>
              <RatingTag rating={rating}>{label}</RatingTag>
              <span className="min-w-0 flex-[1_1_15rem] text-muted-foreground">{reason}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-5 text-sm text-muted-foreground">{t("disclaimer")}</p>
      {children}
    </section>
  )
}

export function PackSection({ day }: { day: DayView }) {
  const t = useTranslations("Panel.beta.weather")
  return (
    <section className="flex flex-wrap items-start gap-x-12 gap-y-7 bg-beige px-5 py-12 sm:px-8">
      <div className="min-w-0 flex-[1_1_17rem]">
        <h3 className="font-title text-3xl leading-tight text-forest">{t("packTitle", { day: day.short })}</h3>
        <p className="mb-5 mt-2 text-foreground/80">{t("packText")}</p>
        <Link href="/equipos" className={SECONDARY}>{t("packLink")}</Link>
      </div>
      <ul className="grid min-w-0 flex-[999_1_28rem] grid-cols-[repeat(auto-fit,minmax(min(14rem,100%),1fr))] gap-x-8">
        {day.packing.map(({ title, why }) => (
          <li key={title} className="border-b border-[#cdb995] py-3">
            <strong className="font-semibold">{title}</strong>
            <span className="block text-[15px] text-foreground/80">{why}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function RockSection({ day }: { day: DayView }) {
  const t = useTranslations("Panel.beta.weather")
  return (
    <section className="px-5 py-12 sm:px-8">
      <h3 className="font-title text-3xl leading-tight">{t("rockTitle")}</h3>
      <p className="mt-2 max-w-2xl text-muted-foreground">{t("rockText")}</p>
      <ul className="mt-5 max-w-3xl border-t border-border">
        {day.rock.map(({ name, note, state, label }) => (
          <li key={name} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-border py-3.5">
            <span className="min-w-0 flex-[1_1_16rem]">
              <strong className="font-semibold">{name}</strong>
              <span className="block text-[15px] text-muted-foreground">{note}</span>
            </span>
            <RatingTag rating={state === "dry" ? "ideal" : state === "check" ? "ok" : "poor"}>{label}</RatingTag>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function EventsSection({ events }: { events: WeatherView["events"] }) {
  const t = useTranslations("Panel.beta.weather")
  return (
    <section className="border-t border-border px-5 py-12 sm:px-8">
      <h3 className="font-title text-3xl leading-tight">{t("eventsTitle")}</h3>
      <p className="mt-2 max-w-2xl text-muted-foreground">{t("eventsText")}</p>
      <ul className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(min(19rem,100%),1fr))] gap-x-10">
        {events.map(({ date, number, month, title, text }) => (
          <li key={`${date}-${title}`} className="flex gap-4 border-t border-border py-4">
            <span className="w-20 shrink-0 text-orange-dark">
              <span className="block font-title text-3xl leading-none">{number}</span>
              <span className="text-sm">{month}</span>
            </span>
            <span className="min-w-0">
              <strong className="block font-semibold">{title}</strong>
              <span className="text-[15px] text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

const HOURS = ["18:00", "21:00", "00:00", "03:00", "06:00"]

function NightBar({ label, bars, color }: { label: string; bars: { left: number; width: number }[]; color: string }) {
  return (
    <div>
      <p className="mb-1.5 text-[15px]">{label}</p>
      <div aria-hidden="true" className="relative h-4 overflow-hidden rounded-full bg-[#284634]">
        {bars.map(({ left, width }) => (
          <span key={left} className={cn("absolute inset-y-0 rounded-full", color)} style={{ left: `${left}%`, width: `${width}%` }} />
        ))}
      </div>
    </div>
  )
}

export function NightSection({ day }: { day: DayView }) {
  const t = useTranslations("Panel.beta.weather")
  const { night, moon } = day
  return (
    <section className="flex flex-wrap items-center gap-x-14 gap-y-9 bg-[#0f2418] px-5 py-14 text-[#f4f1e8] sm:px-8">
      <div className="min-w-52 flex-[1_1_13rem] text-center">
        <MoonDrawing moon={moon} label={`${moon.name}, ${t("moonLit", { percent: moon.percent })}`} className="mx-auto w-full max-w-52" />
        <p className="mt-4 font-title text-2xl leading-tight">{moon.name}</p>
        <p className="mt-1 text-[#cdd8c8]">{t("moonLit", { percent: moon.percent })}</p>
      </div>
      <div className="min-w-0 flex-[999_1_26rem]">
        <h3 className="font-title text-3xl leading-tight sm:text-4xl">{t("nightOf", { day: day.short })}</h3>
        <p className="mb-7 mt-3 max-w-2xl text-lg leading-relaxed text-[#e6eadd]">{night.text}</p>
        <div className="space-y-3.5">
          <NightBar label={night.dark} bars={[night.darkBar]} color="bg-[#8fb59b]" />
          <NightBar label={night.moon} bars={night.moonBars} color="bg-[#f6ecd2]" />
          <div aria-hidden="true" className="flex justify-between text-sm tabular-nums text-[#cdd8c8]">
            {HOURS.map((hour) => <span key={hour}>{hour}</span>)}
          </div>
        </div>
        <dl className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(14rem,100%),1fr))] gap-x-8 gap-y-4">
          <div>
            <dt className="font-title text-xl text-orange-light">{t("eveningTitle")}</dt>
            <dd>{night.evening}.</dd>
          </div>
          <div>
            <dt className="font-title text-xl text-orange-light">{t("dawnTitle")}</dt>
            <dd>{night.dawn}.</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
