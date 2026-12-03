"use client"

import { useTranslations } from "next-intl"
import {
  CalendarDays,
  LayoutDashboard,
  Newspaper,
  Package,
  Phone,
  ShieldCheck,
  TentTree,
  UserRound,
  Users2,
} from "lucide-react"
import { PanelFrame, type PanelFrameGroup } from "@/components/panel/panel-frame"
import type { HiddenSections } from "@/lib/site-settings/types"

export function CuentaShell({
  userName,
  hiddenSections,
  children,
}: {
  userName: string
  hiddenSections: HiddenSections
  children: React.ReactNode
}) {
  const t = useTranslations("Cuenta")
  const tNav = useTranslations("Nav")

  // Sections the admin has hidden answer 404: do not offer them here either.
  const groups: PanelFrameGroup[] = [
    {
      key: "data",
      label: t("menu.groups.data"),
      items: [{ href: "/cuenta/perfil", label: t("nav.profile"), icon: UserRound }],
    },
    {
      key: "activity",
      label: t("menu.groups.activity"),
      items: [
        { href: "/cuenta/reservas", label: t("nav.reservations"), icon: CalendarDays },
        { href: "/cuenta/publicaciones", label: t("nav.posts"), icon: Newspaper },
      ],
    },
    {
      key: "explore",
      label: t("menu.groups.explore"),
      items: [
        ...(hiddenSections.reservas
          ? []
          : [{ href: "/reservas", label: tNav("cta"), icon: TentTree }]),
        ...(hiddenSections.equipos
          ? []
          : [{ href: "/equipos", label: tNav("links.equipos"), icon: Package }]),
        ...(hiddenSections.comunidad
          ? []
          : [{ href: "/comunidad", label: tNav("links.comunidad"), icon: Users2 }]),
      ],
    },
    {
      key: "help",
      label: t("menu.groups.help"),
      items: [
        { href: "/contacto", label: tNav("links.contacto"), icon: Phone },
        { href: "/politica-de-privacidad", label: t("nav.privacy"), icon: ShieldCheck },
      ],
    },
  ]

  return (
    <PanelFrame
      title={t("title")}
      userName={userName}
      home={{ href: "/cuenta", label: t("nav.home"), icon: LayoutDashboard }}
      groups={groups.filter((group) => group.items.length > 0)}
      labels={{
        menu: t("menu.label"),
        openMenu: t("menu.open"),
        closeMenu: t("menu.close"),
        menuDescription: t("menu.description"),
        publicHome: t("menu.publicHome"),
        signOut: t("signOut"),
      }}
    >
      {children}
    </PanelFrame>
  )
}
