import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { CuentaPublicacionesPanel } from "@/components/cuenta/cuenta-publicaciones-panel"
import { emptyListLinks } from "@/lib/cuenta/activity"
import { getMyPublications } from "@/lib/cuenta/queries"
import { getHiddenSections } from "@/lib/site-settings"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function CuentaPublicacionesPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["visitante"])
  const [publications, hidden] = await Promise.all([
    getMyPublications(session.user.id),
    getHiddenSections(),
  ])

  return (
    <CuentaPublicacionesPanel publications={publications} publishHref={emptyListLinks(hidden).publish} />
  )
}
