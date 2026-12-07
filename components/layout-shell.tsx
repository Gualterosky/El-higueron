"use client"

import dynamic from "next/dynamic"
import { useTranslations } from "next-intl"
import { Navbar } from "@/components/navbar"
import { Footer } from "@/components/footer"
import { WhatsAppButton } from "@/components/whatsapp-button"
import { MaintenanceScreen } from "@/components/maintenance-screen"
import { AnnouncementModal } from "@/components/announcement-modal"
import { ExternalConsentBanner } from "@/components/external-media-consent"
import { usePathname } from "@/i18n/navigation"
import type { AnnouncementPayload } from "@/lib/announcement/types"
import type { HiddenSections } from "@/lib/site-settings/types"

const ChatBot = dynamic(() => import("@/components/chat-bot").then((mod) => mod.ChatBot), {
  ssr: false,
})

const AUTH_ROUTES = ["/login", "/registro", "/cambiar-contrasena", "/recuperar-contrasena", "/segundo-paso"]
const PANEL_PREFIXES = ["/admin", "/staff", "/cuenta"]

/** Routes reachable while the public site is in maintenance mode. */
const MAINTENANCE_ALLOWED = [
  // /segundo-paso: without it the administrator could not reach /admin to turn maintenance off.
  "/login", "/admin", "/cambiar-contrasena", "/recuperar-contrasena", "/segundo-paso",
  "/politica-de-privacidad", "/terminos-y-condiciones",
  "/politica-de-cookies", "/politica-de-reembolsos",
] as const

function isMaintenanceAllowed(pathname: string) {
  return MAINTENANCE_ALLOWED.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}

export function LayoutShell({
  children,
  maintenanceMode = false,
  hiddenSections,
  announcement = null,
}: {
  children: React.ReactNode
  maintenanceMode?: boolean
  hiddenSections?: HiddenSections
  announcement?: AnnouncementPayload | null
}) {
  const pathname = usePathname()
  const t = useTranslations("Nav")

  if (maintenanceMode && !isMaintenanceAllowed(pathname)) {
    return <MaintenanceScreen />
  }

  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
  const isPanelRoute = PANEL_PREFIXES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )

  if (isAuthRoute || isPanelRoute) {
    return <main className="flex-1">{children}</main>
  }

  return (
    <>
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-forest focus:px-4 focus:py-2 focus:text-white"
      >
        {t("aria.skipToContent")}
      </a>
      <Navbar hiddenSections={hiddenSections} />
      <main id="contenido" tabIndex={-1} className="site-type flex-1 outline-none">{children}</main>
      <Footer hiddenSections={hiddenSections} />
      <aside aria-label={t("aria.quickHelp")}>
        <WhatsAppButton />
        <ChatBot />
      </aside>
      <AnnouncementModal announcement={announcement} />
      <ExternalConsentBanner />
    </>
  )
}
