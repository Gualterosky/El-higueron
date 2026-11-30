import { ReservationsTable } from "@/components/reservas/reservations-table"
import type { ReservationPage } from "@/lib/reservas/queries"

export function AdminReservationsPanel(props: {
  data: ReservationPage
  status: string
  search: string
}) {
  return <ReservationsTable {...props} />
}
