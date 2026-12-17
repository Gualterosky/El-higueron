"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import type { CalendarCell } from "@/lib/clima/view"
import { FactList, FOCUS, MoonDrawing, PRIMARY, Tool } from "./beta-parts"

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const

/** Four weeks with the moon of each night, and the weather where there is a forecast. */
export function WeatherCalendar({ cells, offset }: { cells: CalendarCell[]; offset: number }) {
  const t = useTranslations("Panel.beta.calendar")
  const tWeather = useTranslations("Panel.beta.weather")
  const [selected, setSelected] = useState(Math.min(1, cells.length - 1))
  const cell = cells[selected]

  return (
    <Tool title={t("title")} text={t("text")}>
      <div className="flex flex-wrap items-start gap-8">
        <div className="min-w-0 flex-[999_1_28rem]">
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((day) => (
              <span key={day} aria-hidden="true" className="text-center text-sm text-muted-foreground">{t(`weekdays.${day}`)}</span>
            ))}
            {cells.map((item, index) => (
              <button
                key={item.date}
                type="button"
                aria-label={item.label}
                aria-pressed={index === selected}
                onClick={() => setSelected(index)}
                style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
                className={cn(
                  "flex min-h-[5.25rem] flex-col items-center justify-between rounded-lg border-2 px-0.5 py-2",
                  FOCUS,
                  index === selected
                    ? "border-orange-dark bg-[#ffd9a8]"
                    : item.min ? "border-beige bg-beige hover:border-beige-dark" : "border-border/70 bg-white hover:bg-beige/40",
                )}
              >
                <span className="text-[15px] font-semibold leading-none">{item.number}</span>
                <MoonDrawing moon={item.moon} dark="#7d8a80" className="size-7" />
                <span className="min-h-3.5 text-[13px] leading-none tabular-nums">{item.min}</span>
              </button>
            ))}
          </div>
        </div>

        <aside aria-live="polite" className="min-w-0 flex-[1_1_18rem] rounded-2xl bg-[#0f2418] p-7 text-[#f4f1e8]">
          <h4 className="font-title text-3xl leading-tight">{cell.title}</h4>
          <p className="mb-5 mt-1 text-[#cdd8c8]">{t(cell.min ? "hasForecast" : "noForecastKind")}</p>
          <MoonDrawing moon={cell.moon} dark="#2a4a38" className="mb-4 w-32" />
          <p className="font-title text-xl">{cell.moon.name}</p>
          <p className="mb-5 text-[#cdd8c8]">{tWeather("moonLit", { percent: cell.moon.percent })}. {cell.moonText}</p>
          {cell.min && cell.rain && (
            <FactList dark className="mb-5" facts={[{ label: t("min"), value: cell.min }, { label: t("rain"), value: cell.rain }]} />
          )}
          <p className="mb-6 border-t border-[#3a5745] pt-4">{cell.tip}</p>
          <Link href="/reservas" className={cn(PRIMARY, "w-full")}>{t("book")}</Link>
          <p className="mt-3 text-sm text-[#cdd8c8]">{t("note")}</p>
        </aside>
      </div>
    </Tool>
  )
}
