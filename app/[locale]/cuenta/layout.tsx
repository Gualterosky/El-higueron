import { NextIntlClientProvider } from "next-intl"
import { getMessages, setRequestLocale } from "next-intl/server"
import { panelClientMessages } from "@/i18n/client-messages"
import { requireRole } from "@/lib/auth/session"
import { CuentaShell } from "@/components/panel/cuenta-shell"

export const dynamic = "force-dynamic"

type Props = {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

export default async function CuentaLayout({ children, params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const [session, messages] = await Promise.all([
    requireRole(locale, ["visitante"]),
    getMessages(),
  ])

  return (
    <NextIntlClientProvider messages={panelClientMessages(messages)}>
      <CuentaShell userName={session.user.name}>{children}</CuentaShell>
    </NextIntlClientProvider>
  )
}
