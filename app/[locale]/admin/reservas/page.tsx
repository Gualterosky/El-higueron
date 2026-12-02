import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminReservationsPanel } from "@/components/admin/admin-reservations-panel"
import { getReservationsPage } from "@/lib/reservas/queries"

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; q?: string; page?: string }>
}

export default async function AdminReservationsPage({ params, searchParams }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const { status = "pending", q = "", page = "1" } = await searchParams
  const safeStatus = ["all", "pending", "confirmed", "cancelled", "upcoming"].includes(status) ? status : "pending"
  const data = await getReservationsPage({
    status: safeStatus as "pending" | "confirmed" | "cancelled" | "all" | "upcoming",
    search: q,
    page: Number(page),
  })

  return <AdminReservationsPanel data={data} status={safeStatus} search={q.slice(0, 100)} />
}
