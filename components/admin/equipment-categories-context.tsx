"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { useLocale } from "next-intl"
import {
  DEFAULT_EQUIPMENT_CATEGORIES,
  OTHER_CATEGORY,
  categoryName,
  type EquipmentCategory,
} from "@/lib/equipos/categories"
import { COMBO_CATEGORY } from "@/lib/equipos/types"

const CategoriesContext = createContext<readonly EquipmentCategory[]>(DEFAULT_EQUIPMENT_CATEGORIES)

/** Gives the saved categories to every part of the equipment panel. */
export function EquipmentCategoriesProvider({
  categories,
  children,
}: {
  categories: EquipmentCategory[]
  children: ReactNode
}) {
  return <CategoriesContext.Provider value={categories}>{children}</CategoriesContext.Provider>
}

export function useEquipmentCategories() {
  const categories = useContext(CategoriesContext)
  const locale = useLocale()
  return useMemo(
    () => ({
      categories,
      categoryLabel: (id: string) =>
        id === COMBO_CATEGORY ? "Combo" : categoryName(categories, id, locale),
      hasSizes: (id: string) => categories.some((category) => category.id === id && category.hasSizes),
      /** Ids for a selector; with combos, "Combo" goes right before "Otros". */
      options: (includeCombo: boolean) =>
        categories.flatMap((category) =>
          includeCombo && category.id === OTHER_CATEGORY ? [COMBO_CATEGORY, category.id] : [category.id],
        ),
    }),
    [categories, locale],
  )
}
