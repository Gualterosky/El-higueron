"use client"

import { useTranslations } from "next-intl"
import { CalendarDays, Newspaper } from "lucide-react"
import { Link } from "@/i18n/navigation"
import { PhoneVerificationNotice } from "@/components/cuenta/phone-verification-notice"
import type { PhoneNotice } from "@/lib/auth/phone-notice"
import type { MyActivityCounts } from "@/lib/cuenta/activity"

const CATEGORIES = [
  {
    href: "/cuenta/publicaciones",
    labelKey: "posts",
    icon: Newspaper,
  },
  {
    href: "/cuenta/reservas",
    labelKey: "reservations",
    icon: CalendarDays,
  },
] as const

type Props = {
  userName: string
  /** The account was being closed and its owner came back. */
  recovered: boolean
  /** null: they could not be read. */
  counts: MyActivityCounts | null
  /** The phone waiting for the team, rejected or never verified (section 35). */
  phoneNotice?: PhoneNotice | null
}

export function CuentaHomePanel({ userName, recovered, counts, phoneNotice = null }: Props) {
  const t = useTranslations("Cuenta")
  const stats = [
    { key: "posts", icon: Newspaper, value: counts?.publications, label: t("home.postsLabel") },
    { key: "reservations", icon: CalendarDays, value: counts?.reservations, label: t("home.reservationsLabel") },
  ]

  return (
    <div className="space-y-8">
      {recovered ? (
        <p role="status" className="rounded-xl border border-forest/30 bg-forest/5 px-4 py-3 text-sm font-medium text-forest">
          {t("home.recovered")}
        </p>
      ) : null}

      {phoneNotice ? <PhoneVerificationNotice notice={phoneNotice} /> : null}

      {/* Welcome */}
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-forest">{t("welcome", { name: userName })}</h2>
        <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
      </div>

      {/* Stats */}
      <section className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          {t("home.statsTitle")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {stats.map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.key} className="flex items-center gap-4 rounded-xl border border-border/60 bg-beige/20 px-5 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-forest/10 text-forest">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-semibold tabular-nums text-forest">
                    {/* Without a number, the note under the counters says why. */}
                    {stat.value === undefined ? <span aria-hidden="true">—</span> : stat.value}
                  </p>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                </div>
              </div>
            )
          })}
        </div>
        {counts === null ? (
          <p className="text-sm text-muted-foreground">{t("home.statsUnavailable")}</p>
        ) : null}
      </section>

      {/* Quick-access cards */}
      <section className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          {t("home.quickAccess")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {CATEGORIES.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-start gap-3 rounded-xl border border-border/60 bg-beige/20 px-4 py-4 transition-colors hover:border-forest/40 hover:bg-beige/40"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-forest text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium text-forest group-hover:underline">
                    {t(`home.categories.${item.labelKey}.title`)}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {t(`home.categories.${item.labelKey}.description`)}
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      </section>
    </div>
  )
}
