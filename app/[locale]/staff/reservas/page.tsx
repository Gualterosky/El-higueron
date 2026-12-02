import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { StaffReservasPanel } from "@/components/staff/staff-reservas-panel"
import { getReservationsPage } from "@/lib/reservas/queries"

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; q?: string; page?: string }>
}

export default async function StaffReservationsPage({ params, searchParams }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["staff", "administrador"])
  const { status = "pending", q = "", page = "1" } = await searchParams
  const safeStatus = ["all", "pending", "confirmed", "cancelled", "upcoming"].includes(status) ? status : "pending"
  const data = await getReservationsPage({
    status: safeStatus as "pending" | "confirmed" | "cancelled" | "all" | "upcoming",
    search: q,
    page: Number(page),
  })

  return <StaffReservasPanel data={data} status={safeStatus} search={q.slice(0, 100)} />
}
