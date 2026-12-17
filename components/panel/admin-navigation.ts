import {
  BadgeCheck,
  Baby,
  BotMessageSquare,
  Calculator,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  CloudMoon,
  DoorOpen,
  Compass,
  Contact,
  Footprints,
  Gift,
  HandHelping,
  LayoutDashboard,
  MapPin,
  Newspaper,
  NotebookPen,
  Package,
  PanelsTopLeft,
  PartyPopper,
  QrCode,
  Route,
  ShieldAlert,
  Sparkles,
  SquareParking,
  Stamp,
  Star,
  Telescope,
  UserRound,
  Users,
  Users2,
  UsersRound,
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
      { href: "/admin/beta/clima-con-mr-gaque", labelKey: "betaFull", icon: Telescope },
      // Ideas to try with the team (section 45): each one reads its own tables, except the plan.
      { href: "/admin/beta/libreta", labelKey: "betaLogbook", icon: NotebookPen },
      { href: "/admin/beta/beta-en-la-linea", labelKey: "betaTips", icon: Route },
      { href: "/admin/beta/quien-va", labelKey: "betaWho", icon: UsersRound },
      { href: "/admin/beta/arma-tu-plan", labelKey: "betaPlan", icon: Calculator },
      { href: "/admin/beta/bono-de-regalo", labelKey: "betaGift", icon: Gift },
      { href: "/admin/beta/pase-de-llegada", labelKey: "betaPass", icon: QrCode },
      // Second round of ideas (section 45.10): logistics first, then the visitor-facing ones.
      { href: "/admin/beta/cupos-de-carro", labelKey: "betaParking", icon: SquareParking },
      { href: "/admin/beta/calendario-de-cupos", labelKey: "betaCalendar", icon: CalendarRange },
      { href: "/admin/beta/mingas", labelKey: "betaMinga", icon: HandHelping },
      { href: "/admin/beta/plan-familiar", labelKey: "betaFamily", icon: Baby },
      { href: "/admin/beta/cotizador-de-grupos", labelKey: "betaGroup", icon: PartyPopper },
      { href: "/admin/beta/cerca-de-aqui", labelKey: "betaNearby", icon: MapPin },
      { href: "/admin/beta/caminatas-cortas", labelKey: "betaTrails", icon: Footprints },
      { href: "/admin/beta/pasaporte-de-noches", labelKey: "betaPassport", icon: Stamp },
    ],
  },
] as const
