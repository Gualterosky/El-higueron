import { NextIntlClientProvider } from "next-intl"
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server"
import { PanelShell } from "@/components/panel/panel-shell"
import { Toaster } from "@/components/ui/sonner"
import { panelClientMessages } from "@/i18n/client-messages"
import { getPendingPhoneReviews, withPendingCount } from "@/lib/auth/phone-review-count"
import { requireRole } from "@/lib/auth/session"

export const dynamic = "force-dynamic"

type Props = {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

export default async function StaffLayout({ children, params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const [session, t, messages, pendingReviews] = await Promise.all([
    requireRole(locale, ["staff", "administrador"]),
    getTranslations("Panel"),
    getMessages(),
    getPendingPhoneReviews(),
  ])

  const role = session.user.role === "administrador" ? "administrador" : "staff"
  const translations = {
    title: t("staffTitle"),
    signOut: t("signOut"),
    nav: {
      dashboard: t("nav.dashboard"),
      profile: t("nav.profile"),
      reservations: t("nav.reservations"),
      visitors: t("nav.visitors"),
      verifications: withPendingCount(t("nav.verifications"), pendingReviews),
      posts: t("nav.posts"),
      equipment: t("nav.equipment"),
      comunidad: t("nav.comunidad"),
      guides: t("nav.guides"),
      content: t("nav.content"),
    },
  }

  return (
    <NextIntlClientProvider messages={panelClientMessages(messages)}>
      <PanelShell role={role} userName={session.user.name} translations={translations}>
        {children}
      </PanelShell>
      <Toaster position="bottom-right" richColors />
    </NextIntlClientProvider>
  )
}
