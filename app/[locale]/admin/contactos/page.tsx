import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminContactsPanel } from "@/components/admin/admin-contacts-panel"
import { getContactsPage } from "@/lib/contacts/queries"
import { parsePage } from "@/lib/pagination"

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ page?: string }>
}

export default async function AdminContactsPage({ params, searchParams }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const { page } = await searchParams
  const data = await getContactsPage(parsePage(page))

  return <AdminContactsPanel data={data} />
}
