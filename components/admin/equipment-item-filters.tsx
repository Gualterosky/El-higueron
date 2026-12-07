"use client"

import { useId, useState } from "react"
import { useTranslations } from "next-intl"
import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { EquipmentItemRow } from "@/lib/equipos/item-queries"
import {
  EMPTY_ITEM_FILTERS,
  filterEquipmentItems,
  tallaOptions,
  type EquipmentItemFilters as Filters,
} from "@/lib/equipos/search"
import {
  EQUIPMENT_ITEM_CATEGORIES,
  EQUIPMENT_ITEM_STATUSES,
  EQUIPMENT_PANEL_CATEGORIES,
} from "@/lib/equipos/types"

/** State + result of the search box and filters of an equipment list. */
export function useEquipmentItemFilters(items: EquipmentItemRow[]) {
  const t = useTranslations("Panel.equipment")
  const [filters, setFilters] = useState<Filters>(EMPTY_ITEM_FILTERS)

  const sizes = tallaOptions(items, filters.category)
  // A size that does not exist in the chosen category is ignored.
  const effective = sizes.includes(filters.talla) ? filters : { ...filters, talla: "all" }
  const filtered = filterEquipmentItems(items, effective, (category) =>
    t(`categories.${category}` as Parameters<typeof t>[0]),
  )

  return { filters: effective, setFilters, sizes, filtered, total: items.length }
}

/** Search box + filters. `showStatus` is off where every item has the same status.
 *  `includeCombo` adds "Combo" to the categories (the inventory list shows combos too). */
export function EquipmentItemFilters({
  state,
  showStatus = true,
  includeCombo = false,
}: {
  state: ReturnType<typeof useEquipmentItemFilters>
  showStatus?: boolean
  includeCombo?: boolean
}) {
  const t = useTranslations("Panel.equipment")
  const searchId = useId()
  const { filters, setFilters, sizes, filtered, total } = state

  const update = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch })
  const isActive =
    filters.query.trim() !== "" ||
    filters.category !== "all" ||
    filters.talla !== "all" ||
    filters.status !== "all"

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <div className={cn("relative", showStatus ? "min-w-48 flex-1" : "basis-full")}>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={searchId}
            type="search"
            value={filters.query}
            onChange={(e) => update({ query: e.target.value })}
            // Inside "Agregar renta", Enter must not submit the form.
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault()
            }}
            placeholder={t("search.placeholder")}
            aria-label={t("search.placeholder")}
            className="pl-9"
          />
        </div>

        <Select value={filters.category} onValueChange={(category) => update({ category })}>
          <SelectTrigger aria-label={t("search.category")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("search.allCategories")}</SelectItem>
            {(includeCombo ? EQUIPMENT_PANEL_CATEGORIES : EQUIPMENT_ITEM_CATEGORIES).map((category) => (
              <SelectItem key={category} value={category}>
                {t(`categories.${category}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {sizes.length > 0 && (
          <Select value={filters.talla} onValueChange={(talla) => update({ talla })}>
            <SelectTrigger aria-label={t("search.size")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("search.allSizes")}</SelectItem>
              {sizes.map((size) => (
                <SelectItem key={size} value={size}>
                  {t("tallaLabel")} {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {showStatus && (
          <Select value={filters.status} onValueChange={(status) => update({ status })}>
            <SelectTrigger aria-label={t("search.status")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("search.allStatuses")}</SelectItem>
              {EQUIPMENT_ITEM_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {t(`status.${status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {t("search.count", { shown: filtered.length, total })}
        </p>
        {isActive && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setFilters(EMPTY_ITEM_FILTERS)}
            className="gap-1"
          >
            <X className="h-3.5 w-3.5" />
            {t("search.clear")}
          </Button>
        )}
      </div>
    </div>
  )
}
