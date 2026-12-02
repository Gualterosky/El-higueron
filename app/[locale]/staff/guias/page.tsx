import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminGuidesPanel } from "@/components/admin/admin-guides-panel"
import { getAllGuides } from "@/lib/guias/queries"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function StaffGuidesPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["staff", "administrador"])
  const guides = await getAllGuides()

  return <AdminGuidesPanel initialGuides={guides} />
}