import {
  BadgeCheck,
  BotMessageSquare,
  CalendarDays,
  ClipboardList,
  CloudMoon,
  DoorOpen,
  Compass,
  Contact,
  LayoutDashboard,
  Newspaper,
  Package,
  PanelsTopLeft,
  ShieldAlert,
  Sparkles,
  Star,
  UserRound,
  Users,
  Users2,
} from "lucide-react"

export const ADMIN_HOME = {
  href: "/admin",
  icon: LayoutDashboard,
} as const

/** Only in the side menu: the /admin home lists tools, not personal pages. */
export const ADMIN_PROFILE = {
  href: "/admin/perfil",
  icon: UserRound,
} as const

export const ADMIN_NAV_GROUPS = [
  {
    key: "operations",
    items: [
      { href: "/admin/reservas", labelKey: "reservations", icon: CalendarDays },
      { href: "/admin/ingresos", labelKey: "visitors", icon: DoorOpen },
      { href: "/admin/equipos", labelKey: "equipment", icon: Package },
      { href: "/admin/guias", labelKey: "guides", icon: Compass },
      { href: "/admin/bitacora-muro", labelKey: "wallLog", icon: ClipboardList },
    ],
  },
  {
    key: "community",
    items: [
      { href: "/admin/publicaciones", labelKey: "posts", icon: Newspaper },
      { href: "/admin/comunidad", labelKey: "comunidad", icon: Users2 },
      { href: "/admin/resenas", labelKey: "reviews", icon: Star },
    ],
  },
  {
    key: "people",
    items: [
      { href: "/admin/usuarios", labelKey: "users", icon: Users },
      { href: "/admin/verificaciones", labelKey: "verifications", icon: BadgeCheck },
      { href: "/admin/contactos", labelKey: "contacts", icon: Contact },
    ],
  },
  {
    key: "site",
    items: [
      { href: "/admin/contenido", labelKey: "content", icon: PanelsTopLeft },
      { href: "/admin/chatbot", labelKey: "chatbot", icon: BotMessageSquare },
      { href: "/admin/errores", labelKey: "errors", icon: ShieldAlert },
    ],
  },
  // Pages being tested, not linked from the public site (system_architecture.md, section 44).
  {
    key: "beta",
    items: [
      { href: "/admin/beta/clima-y-cielo", labelKey: "betaWeather", icon: CloudMoon },
      { href: "/admin/beta/mr-gaque-clima", labelKey: "betaGaque", icon: Sparkles },
    ],
  },
] as const
