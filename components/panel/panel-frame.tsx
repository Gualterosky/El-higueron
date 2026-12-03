"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { LogOut, Menu } from "lucide-react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Link, usePathname, useRouter } from "@/i18n/navigation"
import { signOut } from "@/lib/auth-client"
import { SiteLogo } from "@/components/site-logo"
import { cn } from "@/lib/utils"

export type PanelFrameItem = {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

export type PanelFrameGroup = {
  key: string
  label: string
  items: PanelFrameItem[]
}

export type PanelFrameLabels = {
  menu: string
  openMenu: string
  closeMenu: string
  menuDescription: string
  publicHome: string
  signOut: string
}

type NavigationProps = {
  home: PanelFrameItem
  groups: PanelFrameGroup[]
  label: string
  onNavigate?: () => void
}

function BrandLink({ label }: { label: string }) {
  const tNav = useTranslations("Nav")
  const tMeta = useTranslations("Meta")

  return (
    <Link
      href="/"
      aria-label={label}
      className="inline-flex min-h-12 items-center gap-3 rounded-lg outline-none motion-safe:transition-opacity hover:opacity-75 focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
    >
      <SiteLogo alt={tMeta("logoAlt")} className="h-10 w-auto" priority />
      <span className="font-brand text-lg text-forest">
        {tNav("brand")}
      </span>
    </Link>
  )
}

function Navigation({ home, groups, label, onNavigate }: NavigationProps) {
  const pathname = usePathname()

  function renderLink(item: PanelFrameItem, active: boolean) {
    const Icon = item.icon
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={onNavigate}
        className={cn(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium outline-none motion-safe:transition-colors focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2",
          active
            ? "bg-forest text-white shadow-sm"
            : "text-foreground/75 hover:bg-beige/60 hover:text-forest",
        )}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {item.label}
      </Link>
    )
  }

  return (
    <nav aria-label={label} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-5">
      {renderLink(home, pathname === home.href)}
      {groups.map((group) => (
        <div key={group.key} className="space-y-1">
          <h2 className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-forest/70">
            {group.label}
          </h2>
          {group.items.map((item) =>
            renderLink(item, pathname === item.href || pathname.startsWith(`${item.href}/`)),
          )}
        </div>
      ))}
    </nav>
  )
}

function UserFooter({
  userName,
  signOutLabel,
  onSignOut,
}: {
  userName: string
  signOutLabel: string
  onSignOut: () => void
}) {
  return (
    <div className="border-t border-border/60 px-4 py-4">
      <p className="truncate px-2 text-sm font-semibold text-forest">{userName}</p>
      <Button
        type="button"
        variant="ghost"
        className="mt-2 w-full justify-start gap-2 text-muted-foreground"
        onClick={onSignOut}
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        {signOutLabel}
      </Button>
    </div>
  )
}

/** Layout and menu shared by /admin and /cuenta: side menu on desktop, sheet on mobile. */
export function PanelFrame({
  title,
  userName,
  home,
  groups,
  labels,
  children,
}: {
  title: string
  userName: string
  home: PanelFrameItem
  groups: PanelFrameGroup[]
  labels: PanelFrameLabels
  children: React.ReactNode
}) {
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)

  async function handleSignOut() {
    await signOut()
    router.push("/")
    router.refresh()
  }

  const footer = (
    <UserFooter userName={userName} signOutLabel={labels.signOut} onSignOut={handleSignOut} />
  )

  return (
    <div className="relative min-h-screen bg-beige/25">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top_left,var(--beige),transparent_70%)] opacity-60"
      />
      <div className="relative mx-auto grid min-h-screen max-w-[92rem] items-start gap-4 px-4 py-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:py-6">
        <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] flex-col overflow-hidden rounded-3xl border border-border/70 bg-white/95 shadow-sm lg:flex">
          <div className="border-b border-border/60 px-5 py-5">
            <BrandLink label={labels.publicHome} />
            <h1 className="mt-4 text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">
              {title}
            </h1>
          </div>
          <Navigation home={home} groups={groups} label={labels.menu} />
          {footer}
        </aside>

        <div className="min-w-0 space-y-4 lg:space-y-0">
          <header className="sticky top-0 z-30 flex items-center justify-between rounded-2xl border border-border/70 bg-white/95 px-4 py-2 shadow-sm backdrop-blur lg:hidden">
            <h1 className="sr-only">{title}</h1>
            <BrandLink label={labels.publicHome} />
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button type="button" variant="outline" size="icon" aria-label={labels.openMenu}>
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                closeLabel={labels.closeMenu}
                className="w-[min(21rem,90vw)] gap-0 p-0"
              >
                <SheetHeader className="border-b border-border/60 px-5 py-5 pr-12">
                  <SheetTitle className="text-forest">{title}</SheetTitle>
                  <SheetDescription>{labels.menuDescription}</SheetDescription>
                </SheetHeader>
                <Navigation
                  home={home}
                  groups={groups}
                  label={labels.menu}
                  onNavigate={() => setMenuOpen(false)}
                />
                {footer}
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
