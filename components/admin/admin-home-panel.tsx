"use client"

import { useTranslations } from "next-intl"
import { ArrowUpRight } from "lucide-react"
import { ADMIN_NAV_GROUPS } from "@/components/panel/admin-navigation"
import { Link } from "@/i18n/navigation"

export function AdminHomePanel() {
  const t = useTranslations("Panel")

  return (
    <div className="space-y-9">
      <header className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-forest to-forest-light px-6 py-8 text-white sm:px-9 sm:py-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full border-[32px] border-white/5" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 right-32 h-56 w-56 rounded-full border-[24px] border-white/5" />
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-beige">
            {t("adminTitle")}
          </p>
          <h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
            {t("adminWelcome")}
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
            {t("adminDescription")}
          </p>
        </div>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        {ADMIN_NAV_GROUPS.map((group, index) => {
          return (
            <section key={group.key} aria-labelledby={`admin-group-${group.key}`} className="rounded-2xl border border-border/70 bg-beige/15 p-4 sm:p-5">
              <div className="mb-5 flex items-start gap-4 px-1 pt-1">
                <span aria-hidden="true" className="pt-1 text-xs font-semibold tabular-nums text-orange-dark">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 id={`admin-group-${group.key}`} className="text-xl font-semibold tracking-tight text-forest">
                    {t(`adminNav.groups.${group.key}`)}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t(`home.groups.${group.key}`)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group flex items-center gap-3 rounded-xl border border-border/60 bg-white px-3 py-3 outline-none motion-safe:transition-[border-color,background-color,transform] motion-safe:hover:-translate-y-0.5 hover:border-forest/40 hover:bg-white focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-beige/50 text-forest motion-safe:transition-colors group-hover:bg-forest group-hover:text-white">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-forest">
                          {t(`home.categories.${item.labelKey}.title`)}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {t(`home.categories.${item.labelKey}.description`)}
                        </span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 self-start text-stone motion-safe:transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest" aria-hidden="true" />
                    </Link>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
