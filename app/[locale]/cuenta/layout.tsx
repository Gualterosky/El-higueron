import { NextIntlClientProvider } from "next-intl"
import { getMessages, setRequestLocale } from "next-intl/server"
import { panelClientMessages } from "@/i18n/client-messages"
import { requireRole } from "@/lib/auth/session"
import { CuentaShell } from "@/components/panel/cuenta-shell"
import { getHiddenSections } from "@/lib/site-settings"

export const dynamic = "force-dynamic"

type Props = {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

export default async function CuentaLayout({ children, params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const [session, messages, hiddenSections] = await Promise.all([
    requireRole(locale, ["visitante"]),
    getMessages(),
    getHiddenSections(),
  ])

  return (
    <NextIntlClientProvider messages={panelClientMessages(messages)}>
      <CuentaShell userName={session.user.name} hiddenSections={hiddenSections}>
        {children}
      </CuentaShell>
    </NextIntlClientProvider>
  )
}
