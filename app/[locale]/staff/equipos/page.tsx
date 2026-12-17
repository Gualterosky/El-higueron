import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminEquipmentPanel } from "@/components/admin/admin-equipment-panel"
import { getAllEquipmentItems, getAllEquipmentItemRentals } from "@/lib/equipos/item-queries"
import { getEquipmentCategories } from "@/lib/equipos/category-queries"
import { getAllEquipmentCombos } from "@/lib/equipos/combo-queries"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function StaffEquipmentPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["staff", "administrador"])
  const [categories, items, rentals, combos] = await Promise.all([
    getEquipmentCategories(),
    getAllEquipmentItems(),
    getAllEquipmentItemRentals(),
    getAllEquipmentCombos(),
  ])

  return (
    <AdminEquipmentPanel
      categories={categories}
      initialItems={items}
      initialRentals={rentals}
      initialCombos={combos}
    />
  )
}
