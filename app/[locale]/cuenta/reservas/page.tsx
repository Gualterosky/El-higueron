import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { CuentaReservasPanel } from "@/components/cuenta/cuenta-reservas-panel"
import { emptyListLinks } from "@/lib/cuenta/activity"
import { getMyReservations } from "@/lib/cuenta/queries"
import { getHiddenSections } from "@/lib/site-settings"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function CuentaReservasPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["visitante"])
  const [reservations, hidden] = await Promise.all([
    getMyReservations(session.user.id),
    getHiddenSections(),
  ])

  return <CuentaReservasPanel reservations={reservations} bookHref={emptyListLinks(hidden).book} />
}
