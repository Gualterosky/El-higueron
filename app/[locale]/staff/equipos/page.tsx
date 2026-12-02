import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminEquipmentPanel } from "@/components/admin/admin-equipment-panel"
import { getAllEquipmentItems, getAllEquipmentItemRentals } from "@/lib/equipos/item-queries"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function StaffEquipmentPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["staff", "administrador"])
  const [items, rentals] = await Promise.all([
    getAllEquipmentItems(),
    getAllEquipmentItemRentals(),
  ])

  return <AdminEquipmentPanel initialItems={items} initialRentals={rentals} />
}
