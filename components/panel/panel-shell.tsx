"use client"

import { useState } from "react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import {
  CalendarDays,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Newspaper,
  Package,
  PanelsTopLeft,
  Users2,
} from "lucide-react"
import { ADMIN_HOME, ADMIN_NAV_GROUPS } from "@/components/panel/admin-navigation"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Link, usePathname, useRouter } from "@/i18n/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { signOut } from "@/lib/auth-client"
import type { Role } from "@/lib/auth/roles"
import { R2_BASE_URL } from "@/lib/media/r2-url"

type NavItem = {
  href: string
  labelKey: string
  icon: React.ComponentType<{ className?: string }>
}

const STAFF_ITEMS: NavItem[] = [
  {
    href: "/staff",
    labelKey: "dashboard",
    icon: LayoutDashboard,
  },
  {
    href: "/staff/reservas",
    labelKey: "reservations",
    icon: CalendarDays,
  },
  {
    href: "/staff/publicaciones",
    labelKey: "posts",
    icon: Newspaper,
  },
  {
    href: "/staff/equipos",
    labelKey: "equipment",
    icon: Package,
  },
  {
    href: "/staff/comunidad",
    labelKey: "comunidad",
    icon: Users2,
  },
  {
    href: "/staff/guias",
    labelKey: "guides",
    icon: Compass,
  },
  {
    href: "/staff/contenido",
    labelKey: "content",
    icon: PanelsTopLeft,
  },
]

function AdminBrandLink({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("Panel.adminNav")
  const tNav = useTranslations("Nav")
  const tMeta = useTranslations("Meta")

  return (
    <Link
      href="/"
      onClick={onNavigate}
      aria-label={t("publicHome")}
      className="inline-flex min-h-12 items-center gap-3 rounded-lg outline-none motion-safe:transition-opacity hover:opacity-75 focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
    >
      <Image
        src={`${R2_BASE_URL}/Logo-verde.png`}
        alt={tMeta("logoAlt")}
        width={40}
        height={40}
        className="h-10 w-auto"
        priority
      />
      <span className="text-base font-semibold tracking-tight text-forest">
        {tNav("brand")}
      </span>
    </Link>
  )
}

function AdminNavigation({
  pathname,
  labels,
  onNavigate,
}: {
  pathname: string
  labels: PanelTranslations["nav"]
  onNavigate?: () => void
}) {
  const t = useTranslations("Panel.adminNav")

  function linkClass(active: boolean) {
    return cn(
      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium outline-none motion-safe:transition-colors focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2",
      active
        ? "bg-forest text-white shadow-sm"
        : "text-foreground/75 hover:bg-beige/60 hover:text-forest",
    )
  }

  return (
    <nav aria-label={t("menuLabel")} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-5">
      <Link
        href={ADMIN_HOME.href}
        aria-current={pathname === ADMIN_HOME.href ? "page" : undefined}
        onClick={onNavigate}
        className={linkClass(pathname === ADMIN_HOME.href)}
      >
        <ADMIN_HOME.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t("dashboard")}
      </Link>
      {ADMIN_NAV_GROUPS.map((group) => (
        <div key={group.key} className="space-y-1">
          <h2 className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-forest/70">
            {t(`groups.${group.key}`)}
          </h2>
          {group.items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
                className={linkClass(active)}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {labels[item.labelKey]}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

type PanelTranslations = {
  title: string
  signOut: string
  nav: Record<string, string>
}

export function PanelShell({
  role,
  panel = "staff",
  userName,
  children,
  translations,
}: {
  role: Role
  panel?: "admin" | "staff"
  userName: string
  children: React.ReactNode
  translations: PanelTranslations
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const tAdmin = useTranslations("Panel.adminNav")
  const title = translations.title

  async function handleSignOut() {
    await signOut()
    router.push("/")
    router.refresh()
  }

  if (panel === "admin" && role === "administrador") {
    return (
      <div className="relative min-h-screen bg-beige/25">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top_left,var(--beige),transparent_70%)] opacity-60"
        />
        <div className="relative mx-auto grid min-h-screen max-w-[92rem] items-start gap-4 px-4 py-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:py-6">
          <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] flex-col overflow-hidden rounded-3xl border border-border/70 bg-white/95 shadow-sm lg:flex">
            <div className="border-b border-border/60 px-5 py-5">
              <AdminBrandLink />
              <h1 className="mt-4 text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                {title}
              </h1>
            </div>
            <AdminNavigation pathname={pathname} labels={translations.nav} />
            <div className="border-t border-border/60 px-4 py-4">
              <p className="truncate px-2 text-sm font-semibold text-forest">{userName}</p>
              <Button
                type="button"
                variant="ghost"
                className="mt-2 w-full justify-start gap-2 text-muted-foreground"
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {translations.signOut}
              </Button>
            </div>
          </aside>

          <div className="min-w-0 space-y-4 lg:space-y-0">
            <header className="sticky top-0 z-30 flex items-center justify-between rounded-2xl border border-border/70 bg-white/95 px-4 py-2 shadow-sm backdrop-blur lg:hidden">
              <h1 className="sr-only">{title}</h1>
              <AdminBrandLink />
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger asChild>
                  <Button type="button" variant="outline" size="icon" aria-label={tAdmin("openMenu")}>
                    <Menu className="h-5 w-5" aria-hidden="true" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" closeLabel={tAdmin("closeMenu")} className="w-[min(21rem,90vw)] gap-0 p-0">
                  <SheetHeader className="border-b border-border/60 px-5 py-5 pr-12">
                    <SheetTitle className="text-forest">{title}</SheetTitle>
                    <SheetDescription>{tAdmin("menuDescription")}</SheetDescription>
                  </SheetHeader>
                  <AdminNavigation
                    pathname={pathname}
                    labels={translations.nav}
                    onNavigate={() => setMenuOpen(false)}
                  />
                  <div className="border-t border-border/60 px-4 py-4">
                    <p className="truncate px-2 text-sm font-semibold text-forest">{userName}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      className="mt-2 w-full justify-start gap-2 text-muted-foreground"
                      onClick={handleSignOut}
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      {translations.signOut}
                    </Button>
                  </div>
                </SheetContent>
              </Sheet>
            </header>
            <section className="min-w-0 rounded-3xl border border-border/70 bg-white p-5 shadow-sm sm:p-7 lg:p-9">
              {children}
            </section>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-beige/40">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-6 lg:flex-row lg:px-8">
        <aside className="w-full shrink-0 rounded-2xl border border-border/60 bg-white p-5 lg:w-64">
          <div className="mb-6">
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              El Higuerón
            </p>
            <h1 className="mt-1 text-lg font-semibold text-forest">{title}</h1>
            <p className="mt-1 truncate text-sm text-muted-foreground">{userName}</p>
          </div>

          <nav className="flex flex-col gap-1">
            {STAFF_ITEMS.map((item) => {
              const Icon = item.icon
              const active =
                pathname === item.href ||
                (item.href !== "/admin" &&
                  item.href !== "/staff" &&
                  pathname.startsWith(item.href))
              return (
                <Link
                  key={`${item.href}-${item.labelKey}`}
                  href={item.href as "/staff"}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-forest text-white"
                      : "text-muted-foreground hover:bg-beige hover:text-forest",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {translations.nav[item.labelKey]}
                </Link>
              )
            })}
          </nav>

          <div className="mt-6 border-t border-border/60 pt-4">
            <Button
              type="button"
              variant="ghost"
              className="w-full justify-start gap-2 text-muted-foreground"
              onClick={handleSignOut}
            >
              <LogOut className="h-4 w-4" />
              {translations.signOut}
            </Button>
          </div>
        </aside>

        <section className="min-w-0 flex-1 rounded-2xl border border-border/60 bg-white p-6 lg:p-8">
          {children}
        </section>
      </div>
    </div>
  )
}
