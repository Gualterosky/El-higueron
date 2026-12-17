import { NextIntlClientProvider } from "next-intl"
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server"
import { PanelShell } from "@/components/panel/panel-shell"
import { Toaster } from "@/components/ui/sonner"
import { panelClientMessages } from "@/i18n/client-messages"
import { getPendingPhoneReviews, withPendingCount } from "@/lib/auth/phone-review-count"
import { countUnreadSecurityAlerts } from "@/lib/auth/security-alerts"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/auth/session"

export const dynamic = "force-dynamic"

type Props = {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

/** Never breaks the panel (the table may not exist yet). */
async function unreadAlerts(): Promise<number> {
  try {
    return await countUnreadSecurityAlerts(db)
  } catch {
    return 0
  }
}

export default async function AdminLayout({ children, params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const [session, t, messages, pendingReviews, alerts] = await Promise.all([
    requireRole(locale, ["administrador"]),
    getTranslations("Panel"),
    getMessages(),
    getPendingPhoneReviews(),
    unreadAlerts(),
  ])

  const translations = {
    title: t("adminTitle"),
    signOut: t("signOut"),
    nav: {
      dashboard: t("nav.dashboard"),
      profile: t("nav.profile"),
      users: t("nav.users"),
      verifications: withPendingCount(t("nav.verifications"), pendingReviews),
      contacts: t("nav.contacts"),
      reservations: t("nav.reservations"),
      visitors: t("nav.visitors"),
      posts: t("nav.posts"),
      reviews: t("nav.reviews"),
      equipment: t("nav.equipment"),
      comunidad: t("nav.comunidad"),
      guides: t("nav.guides"),
      wallLog: t("nav.wallLog"),
      content: t("nav.content"),
      chatbot: t("nav.chatbot"),
      errors: withPendingCount(t("nav.errors"), alerts),
      betaWeather: t("nav.betaWeather"),
      betaGaque: t("nav.betaGaque"),
      betaFull: t("nav.betaFull"),
      betaLogbook: t("nav.betaLogbook"),
      betaTips: t("nav.betaTips"),
      betaWho: t("nav.betaWho"),
      betaPlan: t("nav.betaPlan"),
      betaGift: t("nav.betaGift"),
      betaPass: t("nav.betaPass"),
      betaParking: t("nav.betaParking"),
      betaCalendar: t("nav.betaCalendar"),
      betaMinga: t("nav.betaMinga"),
      betaFamily: t("nav.betaFamily"),
      betaGroup: t("nav.betaGroup"),
      betaNearby: t("nav.betaNearby"),
      betaTrails: t("nav.betaTrails"),
      betaPassport: t("nav.betaPassport"),
    },
  }

  return (
    <NextIntlClientProvider messages={panelClientMessages(messages)}>
      <PanelShell role="administrador" panel="admin" userName={session.user.name} translations={translations}>
        {children}
      </PanelShell>
      <Toaster position="bottom-right" richColors />
    </NextIntlClientProvider>
  )
}
