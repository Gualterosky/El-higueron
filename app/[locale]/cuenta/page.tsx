import { setRequestLocale } from "next-intl/server"
import { wasReopenedRecently } from "@/lib/auth/close-account"
import { requireRole } from "@/lib/auth/session"
import { db } from "@/lib/db"
import { CuentaHomePanel } from "@/components/cuenta/cuenta-home-panel"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function CuentaPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["visitante"])

  const recovered = await wasReopenedRecently({ db }, session.user.id).catch((error: unknown) => {
    // Only a notice: the page works without it.
    console.error("[auth] wasReopenedRecently failed:", error)
    return false
  })

  return <CuentaHomePanel userName={session.user.name} recovered={recovered} />
}
