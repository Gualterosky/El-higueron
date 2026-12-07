"use client"

import { useId, useMemo, useRef, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { AlertTriangle, Layers, Loader2, Package, Pencil, Plus, Trash2, Wand2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { runAction } from "@/lib/client/run-action"
import { uploadEquipmentImageAction } from "@/lib/equipos/actions"
import { MAX_IMAGE_BYTES } from "@/lib/storage/image-limits"
import {
  createEquipmentComboAction,
  deleteEquipmentComboAction,
  setEquipmentComboFlagsAction,
  updateEquipmentComboAction,
  type ComboActionError,
  type EquipmentComboInput,
} from "@/lib/equipos/combo-actions"
import type { EquipmentComboRow } from "@/lib/equipos/combo-queries"
import type { EquipmentItemRow } from "@/lib/equipos/item-queries"
import {
  COMBO_MAX_PARTS,
  COMBO_MAX_QUANTITY,
  comboAssignedTotal,
  comboAvailableUnits,
  comboListPrice,
  comboPartLabel,
  comboUnits,
  itemMatchesPart,
  modelKey,
  splitComboPrice,
} from "@/lib/equipos/combos"
import { ITEM_DETAILS_MAX_LENGTH, isEquipmentItemCategory } from "@/lib/equipos/types"
import { cn } from "@/lib/utils"

/**
 * Combos in the equipment panel (section 6.b.3 of system_architecture.md): the list
 * inside "Estado del inventario", the create/edit form and the delete dialog. Renting
 * a combo lives in ComboRentalPicker below, used by "Agregar renta".
 */

export const COP = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
})

type Translate = ReturnType<typeof useTranslations<"Panel.equipment">>

function categoryKey(category: string): string {
  return isEquipmentItemCategory(category) ? category : "otros"
}

/** "Carpa de acampar Simond MT500"; items of "otros" show only their name. */
export function usePartLabel() {
  const t = useTranslations("Panel.equipment")
  return (category: string, name: string) =>
    comboPartLabel(t(`categories.${categoryKey(category)}`), category, name)
}

/** Message of a combo action error; the combo-specific ones have their own texts. */
export function comboErrorMessage(t: Translate, error: ComboActionError | "connection"): string {
  return t(`combos.errors.${error}`)
}

/** Models of the inventory (category + name), with how many items and their lowest price. */
export type InventoryModel = {
  key: string
  category: string
  name: string
  count: number
  minPrice: number | null
}

export function listInventoryModels(items: EquipmentItemRow[]): InventoryModel[] {
  const models = new Map<string, InventoryModel>()
  for (const item of items) {
    const key = modelKey(item.category, item.name)
    const model = models.get(key) ?? { key, category: item.category, name: item.name.trim(), count: 0, minPrice: null }
    model.count += 1
    if (item.price != null) model.minPrice = model.minPrice == null ? item.price : Math.min(model.minPrice, item.price)
    models.set(key, model)
  }
  return [...models.values()].sort(
    (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name, "es"),
  )
}

/** Lowercase without accents, like the item search. */
function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()
}

/** Combos that match the text of the search box (name or any of its models). */
export function filterCombos(
  combos: EquipmentComboRow[],
  query: string,
  partLabel: (category: string, name: string) => string,
): EquipmentComboRow[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return combos
  return combos.filter((combo) => {
    const text = normalize([combo.name, ...combo.parts.map((part) => partLabel(part.category, part.modelName))].join(" "))
    return words.every((word) => text.includes(word))
  })
}

// ── List ─────────────────────────────────────────────────────────────────────

export function ComboList({
  combos,
  items,
  onEdit,
  onDelete,
  onChanged,
}: {
  combos: EquipmentComboRow[]
  items: EquipmentItemRow[]
  onEdit: (combo: EquipmentComboRow) => void
  onDelete: (combo: EquipmentComboRow) => void
  onChanged: () => void
}) {
  return (
    <div className="space-y-3">
      {combos.map((combo) => (
        <ComboCard
          key={combo.id}
          combo={combo}
          items={items}
          onEdit={() => onEdit(combo)}
          onDelete={() => onDelete(combo)}
          onChanged={onChanged}
        />
      ))}
    </div>
  )
}

function ComboCard({
  combo,
  items,
  onEdit,
  onDelete,
  onChanged,
}: {
  combo: EquipmentComboRow
  items: EquipmentItemRow[]
  onEdit: () => void
  onDelete: () => void
  onChanged: () => void
}) {
  const t = useTranslations("Panel.equipment")
  const partLabel = usePartLabel()
  const [isPending, startTransition] = useTransition()
  const availableNow = comboAvailableUnits(
    combo.parts,
    items.filter((item) => item.status === "disponible"),
  )
  const listPrice = comboListPrice(combo.parts, items)

  function setFlag(flags: { active?: boolean; showInReservations?: boolean }) {
    startTransition(async () => {
      const result = await runAction(() => setEquipmentComboFlagsAction(combo.id, flags))
      if (result.ok) {
        toast.success(t("combos.flagsSuccess"))
        onChanged()
      } else {
        toast.error(comboErrorMessage(t, result.error))
      }
    })
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4",
        combo.active ? "border-forest/30 bg-forest/5" : "border-border/60 opacity-80",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-beige/40">
          {combo.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img loading="lazy" decoding="async" src={combo.imageUrl} alt={combo.name} className="h-full w-full object-cover" />
          ) : (
            <Layers className="h-10 w-10 text-forest/50" />
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-transparent bg-forest text-white">{t("combos.badge")}</Badge>
            <p className="font-medium text-foreground">{combo.name}</p>
            {!combo.active && <Badge variant="outline">{t("combos.inactive")}</Badge>}
            {combo.active && combo.showInReservations && (
              <Badge variant="outline" className="border-forest/40 text-forest">{t("combos.inReservations")}</Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-medium text-forest">{t("pricePerDay", { price: COP.format(combo.price) })}</span>
            {listPrice != null && listPrice > combo.price && (
              <span className="text-muted-foreground">
                <span className="line-through">{COP.format(listPrice)}</span>{" "}
                {t("combos.savings", { amount: COP.format(listPrice - combo.price) })}
              </span>
            )}
            <span className="text-muted-foreground">{t("combos.availableNow", { count: availableNow })}</span>
            <span className="text-muted-foreground">{t("combos.rentalCount", { count: combo.rentalCount })}</span>
          </div>
          <ul className="space-y-0.5 text-sm text-foreground/90">
            {combo.parts.map((part) => {
              const stock = items.filter((item) => itemMatchesPart(item, part)).length
              return (
                <li key={part.id} className="flex flex-wrap items-center gap-x-2">
                  <span>{t("combos.partLine", { quantity: part.quantity, name: partLabel(part.category, part.modelName) })}</span>
                  <span className="text-xs text-muted-foreground">{t("combos.perUnit", { price: COP.format(part.unitPrice) })}</span>
                  {stock === 0 && (
                    <span className="flex items-center gap-1 text-xs text-orange-dark">
                      <AlertTriangle className="h-3 w-3" aria-hidden />
                      {t("combos.noModelItems")}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
          {combo.details && (
            <p className="line-clamp-3 max-w-xl whitespace-pre-line break-words text-xs text-foreground/80" title={combo.details}>
              <span className="font-medium">{t("form.details")}:</span> {combo.details}
            </p>
          )}
        </div>
      </div>

      <div className="ml-auto flex flex-col items-end gap-2">
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" onClick={onEdit} aria-label={t("combos.editCombo")}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDelete}
            aria-label={t("combos.deleteCombo")}
            className="text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
        <FlagSwitch
          label={t("combos.active")}
          checked={combo.active}
          disabled={isPending}
          onChange={(active) => setFlag({ active })}
        />
        <FlagSwitch
          label={t("combos.showInReservations")}
          checked={combo.showInReservations}
          disabled={isPending}
          onChange={(showInReservations) => setFlag({ showInReservations })}
        />
      </div>
    </div>
  )
}

function FlagSwitch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex items-start gap-2">
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} className="mt-0.5" />
      <div>
        <Label htmlFor={id} className="cursor-pointer text-sm">{label}</Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  )
}

// ── Create / edit ────────────────────────────────────────────────────────────

type DraftPart = { key: string; model: string; category: string; name: string; quantity: string; unitPrice: string }

let draftKey = 0
const newDraftKey = () => `part-${++draftKey}`
const emptyDraftPart = (): DraftPart => ({ key: newDraftKey(), model: "", category: "", name: "", quantity: "1", unitPrice: "" })

function toInt(value: string): number | null {
  if (value.trim() === "") return null
  const number = Number(value)
  return Number.isInteger(number) && number >= 0 ? number : null
}

export function ComboFormDialog({
  combo,
  items,
  open,
  onOpenChange,
  onSaved,
}: {
  combo?: EquipmentComboRow
  items: EquipmentItemRow[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useTranslations("Panel.equipment")
  const partLabel = usePartLabel()
  const models = useMemo(() => listInventoryModels(items), [items])
  const modelsByKey = useMemo(() => new Map(models.map((model) => [model.key, model])), [models])

  const [name, setName] = useState(combo?.name ?? "")
  const [price, setPrice] = useState(combo ? String(combo.price) : "")
  const [details, setDetails] = useState(combo?.details ?? "")
  const [active, setActive] = useState(combo?.active ?? true)
  const [showInReservations, setShowInReservations] = useState(combo?.showInReservations ?? false)
  const [parts, setParts] = useState<DraftPart[]>(() =>
    combo
      ? combo.parts.map((part) => ({
          key: newDraftKey(),
          model: modelKey(part.category, part.modelName),
          category: part.category,
          name: part.modelName,
          quantity: String(part.quantity),
          unitPrice: String(part.unitPrice),
        }))
      : [emptyDraftPart(), emptyDraftPart()],
  )
  const [imageUrl, setImageUrl] = useState(combo?.imageUrl ?? "")
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const priceValue = toInt(price)
  const parsedParts = parts.map((part) => ({
    model: modelsByKey.get(part.model) ?? null,
    category: part.category,
    modelName: part.name,
    quantity: toInt(part.quantity) ?? 0,
    unitPrice: toInt(part.unitPrice) ?? 0,
  }))
  const assigned = comboAssignedTotal(parsedParts)
  const listPrice = parsedParts.every((part) => part.model?.minPrice != null)
    ? parsedParts.reduce((sum, part) => sum + part.quantity * (part.model?.minPrice ?? 0), 0)
    : null
  const difference = priceValue == null ? null : priceValue - assigned

  function updatePart(key: string, patch: Partial<DraftPart>) {
    setParts((current) => current.map((part) => (part.key === key ? { ...part, ...patch } : part)))
  }

  function handleSplit() {
    if (priceValue == null) return
    const prices = splitComboPrice(
      priceValue,
      parsedParts.map((part) => ({ quantity: Math.max(1, part.quantity), referencePrice: part.model?.minPrice ?? null })),
    )
    setParts((current) => current.map((part, index) => ({ ...part, unitPrice: String(prices[index] ?? 0) })))
  }

  async function handleImageUpload(file: File) {
    setError(null)
    if (file.size > MAX_IMAGE_BYTES) {
      setError(t("uploadErrors.too_large"))
      return
    }
    setIsUploading(true)
    try {
      const formData = new FormData()
      formData.set("file", file)
      const result = await uploadEquipmentImageAction(formData)
      if (!result.ok) {
        setError(result.message || t(`uploadErrors.${result.error}`))
        return
      }
      setImageUrl(result.url)
    } catch (uploadError) {
      console.error("[equipos] combo image upload failed:", uploadError)
      setError(t("uploadErrors.failed"))
    } finally {
      setIsUploading(false)
    }
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (priceValue == null) {
      setError(t("combos.errors.validation"))
      return
    }
    const input: EquipmentComboInput = {
      name: name.trim(),
      price: priceValue,
      imageUrl: imageUrl || null,
      details: details.trim() || null,
      active,
      showInReservations,
      // A model no longer in the inventory is sent as it was; the server refuses it.
      parts: parsedParts.map((part) => ({
        category: part.category as EquipmentComboInput["parts"][number]["category"],
        modelName: part.modelName,
        quantity: part.quantity,
        unitPrice: part.unitPrice,
      })),
    }

    startTransition(async () => {
      const result = await runAction(() =>
        combo ? updateEquipmentComboAction(combo.id, input) : createEquipmentComboAction(input),
      )
      if (!result.ok) {
        setError(comboErrorMessage(t, result.error))
        return
      }
      toast.success(combo ? t("combos.updateSuccess") : t("combos.createSuccess"))
      onSaved()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!isPending) onOpenChange(o) }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{combo ? t("combos.editCombo") : t("combos.addCombo")}</DialogTitle>
          <DialogDescription>{t("combos.formDescription")}</DialogDescription>
        </DialogHeader>

        {models.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
            {t("combos.noModels")}
          </p>
        ) : (
          <form id="combo-form" onSubmit={onSubmit} className="flex flex-col gap-4 py-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cb-name">{t("combos.name")}</Label>
              <Input
                id="cb-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("combos.namePlaceholder")}
                required
                minLength={2}
                maxLength={80}
                className="h-10"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cb-price">{t("combos.price")}</Label>
              <Input
                id="cb-price"
                type="number"
                min={0}
                step={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                className="h-10 sm:max-w-60"
              />
              <p className="text-xs text-muted-foreground">
                {listPrice != null
                  ? t("combos.normalPrice", { price: COP.format(listPrice) })
                  : t("combos.normalPriceUnknown")}
                {listPrice != null && priceValue != null && (
                  listPrice > priceValue ? (
                    <span className="ml-2 font-medium text-forest">
                      {t("combos.savings", { amount: COP.format(listPrice - priceValue) })}
                    </span>
                  ) : (
                    <span className="ml-2 font-medium text-orange-dark">{t("combos.noSavings")}</span>
                  )
                )}
              </p>
            </div>

            <fieldset className="flex min-w-0 flex-col gap-3">
              <legend className="text-sm font-medium">{t("combos.parts")}</legend>
              <p className="text-xs text-muted-foreground">{t("combos.partsHint")}</p>

              {parts.map((part) => {
                const model = modelsByKey.get(part.model)
                const missingModel = !model && part.model !== ""
                return (
                  <div key={part.key} className="grid gap-2 rounded-lg border border-border/60 p-3 sm:grid-cols-[minmax(0,1fr)_5.5rem_9rem_auto] sm:items-end">
                    <div className="flex min-w-0 flex-col gap-1">
                      <Label className="text-xs">{t("combos.model")}</Label>
                      <Select
                        value={part.model || undefined}
                        onValueChange={(value) => {
                          const chosen = modelsByKey.get(value)
                          if (chosen) updatePart(part.key, { model: value, category: chosen.category, name: chosen.name })
                        }}
                      >
                        <SelectTrigger className="h-10 w-full min-w-0" aria-label={t("combos.model")}>
                          <SelectValue placeholder={t("combos.modelPlaceholder")} />
                        </SelectTrigger>
                        <SelectContent>
                          {missingModel && (
                            <SelectItem value={part.model}>{partLabel(part.category, part.name)}</SelectItem>
                          )}
                          {models.map((option) => (
                            <SelectItem key={option.key} value={option.key}>
                              {partLabel(option.category, option.name)} ({option.count})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {model?.minPrice != null && (
                        <span className="text-xs text-muted-foreground">
                          {t("combos.normalUnitPrice", { price: COP.format(model.minPrice) })}
                        </span>
                      )}
                      {missingModel && (
                        <span className="text-xs text-orange-dark">{t("combos.noModelItems")}</span>
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`${part.key}-qty`} className="text-xs">{t("combos.quantity")}</Label>
                      <Input
                        id={`${part.key}-qty`}
                        type="number"
                        min={1}
                        max={COMBO_MAX_QUANTITY}
                        step={1}
                        value={part.quantity}
                        onChange={(e) => updatePart(part.key, { quantity: e.target.value })}
                        className="h-10"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`${part.key}-price`} className="text-xs">{t("combos.unitPrice")}</Label>
                      <Input
                        id={`${part.key}-price`}
                        type="number"
                        min={0}
                        step={1}
                        value={part.unitPrice}
                        onChange={(e) => updatePart(part.key, { unitPrice: e.target.value })}
                        className="h-10"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setParts((current) => current.filter((entry) => entry.key !== part.key))}
                      disabled={parts.length <= 1}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      {t("combos.removePart")}
                    </Button>
                  </div>
                )
              })}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setParts((current) => [...current, emptyDraftPart()])}
                  disabled={parts.length >= COMBO_MAX_PARTS}
                  className="gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("combos.addPart")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSplit}
                  disabled={priceValue == null}
                  className="gap-1"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {t("combos.split")}
                </Button>
              </div>

              <div
                className={cn(
                  "rounded-lg px-3 py-2 text-sm",
                  difference === 0 ? "bg-forest/10 text-forest" : "bg-orange/10 text-foreground",
                )}
                aria-live="polite"
              >
                <p className="font-medium">
                  {t("combos.assigned", { assigned: COP.format(assigned), price: COP.format(priceValue ?? 0) })}
                </p>
                <p className="text-xs">
                  {difference === 0
                    ? t("combos.balanced")
                    : difference != null && difference > 0
                      ? t("combos.missing", { amount: COP.format(difference) })
                      : difference != null
                        ? t("combos.over", { amount: COP.format(-difference) })
                        : null}
                </p>
                {comboUnits(parsedParts) < 2 && (
                  <p className="text-xs text-orange-dark">{t("combos.errors.combo_too_few_units")}</p>
                )}
              </div>
            </fieldset>

            <div className="grid gap-3 sm:grid-cols-2">
              <FlagSwitch
                label={t("combos.active")}
                hint={t("combos.activeHint")}
                checked={active}
                onChange={setActive}
              />
              <FlagSwitch
                label={t("combos.showInReservations")}
                hint={t("combos.showInReservationsHint")}
                checked={showInReservations}
                onChange={setShowInReservations}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cb-image">{t("form.image")}</Label>
              <div className="flex items-center gap-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/60 bg-beige/40">
                  {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Package className="h-6 w-6 text-forest/40" />
                  )}
                </div>
                <Input
                  id="cb-image"
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  disabled={isUploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void handleImageUpload(file)
                  }}
                  className="h-10"
                />
                {isUploading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              </div>
              {imageUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setImageUrl("")
                    if (fileInputRef.current) fileInputRef.current.value = ""
                  }}
                  disabled={isUploading || isPending}
                  className="gap-1 self-start text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t("form.removeImage")}
                </Button>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cb-details">{t("form.details")}</Label>
              <Textarea
                id="cb-details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={ITEM_DETAILS_MAX_LENGTH}
                className="min-h-16"
              />
            </div>

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
          </form>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            {t("cancel")}
          </Button>
          {models.length > 0 && (
            <Button
              type="submit"
              form="combo-form"
              disabled={isPending || isUploading}
              className="bg-forest text-white hover:bg-forest/90"
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("save")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Delete ───────────────────────────────────────────────────────────────────

export function DeleteComboDialog({
  combo,
  open,
  onOpenChange,
  onDeleted,
}: {
  combo: EquipmentComboRow
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const t = useTranslations("Panel.equipment")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => deleteEquipmentComboAction(combo.id))
      if (!result.ok) {
        setError(comboErrorMessage(t, result.error))
        return
      }
      toast.success(t("combos.deleteSuccess"))
      onDeleted()
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!isPending) onOpenChange(o) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("combos.deleteCombo")}</AlertDialogTitle>
          <AlertDialogDescription>{t("combos.deleteConfirm", { name: combo.name })}</AlertDialogDescription>
        </AlertDialogHeader>
        {combo.rentalCount > 0 && (
          <p className="text-sm text-foreground">{t("combos.deleteKeepsHistory", { count: combo.rentalCount })}</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t("cancel")}</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={isPending} onClick={handleDelete} className="text-white">
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("deleteDefinitively")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// ── Renting a combo ──────────────────────────────────────────────────────────

/** One physical item per unit of each part, with the amount charged for it. */
export type ComboRentalDraft = {
  comboId: string
  slots: { partId: string; itemId: string; price: string }[]
}

export function emptyComboDraft(combo: EquipmentComboRow): ComboRentalDraft {
  return {
    comboId: combo.id,
    slots: combo.parts.flatMap((part) =>
      Array.from({ length: part.quantity }, () => ({ partId: part.id, itemId: "", price: String(part.unitPrice) })),
    ),
  }
}

/** The lines to send, or null while an item is missing or a price is not a whole number. */
export function comboDraftLines(draft: ComboRentalDraft | null) {
  if (!draft) return null
  const lines = draft.slots.map((slot) => ({ partId: slot.partId, itemId: slot.itemId, price: toInt(slot.price) }))
  if (lines.some((line) => !line.itemId || line.price == null)) return null
  return lines as { partId: string; itemId: string; price: number }[]
}

export function ComboRentalPicker({
  combos,
  items,
  draft,
  onChange,
}: {
  combos: EquipmentComboRow[]
  items: EquipmentItemRow[]
  draft: ComboRentalDraft | null
  onChange: (draft: ComboRentalDraft | null) => void
}) {
  const t = useTranslations("Panel.equipment")
  const partLabel = usePartLabel()
  const available = items.filter((item) => item.status === "disponible")
  const activeCombos = combos.filter((combo) => combo.active)
  const combo = activeCombos.find((entry) => entry.id === draft?.comboId) ?? null

  if (activeCombos.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
        {t("combos.noActiveCombos")}
      </p>
    )
  }

  const chosen = new Set(draft?.slots.map((slot) => slot.itemId).filter(Boolean))
  const charged = draft?.slots.reduce((sum, slot) => sum + (toInt(slot.price) ?? 0), 0) ?? 0
  const pickedItems = draft?.slots.map((slot) => items.find((item) => item.id === slot.itemId)) ?? []
  const separate = pickedItems.every((item) => item?.price != null)
    ? pickedItems.reduce((sum, item) => sum + (item?.price ?? 0), 0)
    : null

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("combos.chooseCombo")}</legend>
        <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-border/60 p-1">
          {activeCombos.map((entry) => {
            const units = comboAvailableUnits(entry.parts, available)
            return (
              <label
                key={entry.id}
                className={cn(
                  "flex items-center gap-3 rounded-md border border-transparent p-2 has-[:checked]:border-forest has-[:checked]:bg-forest/10 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
                  units === 0 ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-beige/60",
                )}
              >
                <input
                  type="radio"
                  name="comboId"
                  value={entry.id}
                  checked={draft?.comboId === entry.id}
                  disabled={units === 0}
                  onChange={() => onChange(emptyComboDraft(entry))}
                  className="h-4 w-4 shrink-0 accent-forest"
                />
                <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-beige">
                  {entry.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img loading="lazy" decoding="async" src={entry.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Layers className="h-6 w-6 text-forest/50" />
                  )}
                </span>
                <span className="min-w-0 space-y-0.5 text-sm">
                  <span className="block font-medium text-foreground">
                    {entry.name} · {COP.format(entry.price)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {entry.parts.map((part) => t("combos.partLine", { quantity: part.quantity, name: partLabel(part.category, part.modelName) })).join(" + ")}
                  </span>
                  <span className="block text-xs text-muted-foreground">{t("combos.availableNow", { count: units })}</span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      {combo && draft && (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="text-sm font-medium">{t("combos.chooseItems")}</legend>
          {combo.parts.map((part) => {
            const slots = draft.slots
              .map((slot, index) => ({ slot, index }))
              .filter(({ slot }) => slot.partId === part.id)
            const candidates = available.filter((item) => itemMatchesPart(item, part))
            return slots.map(({ slot, index }, unit) => (
              <div key={`${part.id}-${unit}`} className="grid gap-2 rounded-lg border border-border/60 p-3 sm:grid-cols-[minmax(0,1fr)_9rem] sm:items-end">
                <div className="flex min-w-0 flex-col gap-1">
                  <Label className="text-xs">
                    {t("combos.slotLabel", { name: partLabel(part.category, part.modelName), index: unit + 1 })}
                  </Label>
                  <Select
                    value={slot.itemId || undefined}
                    onValueChange={(itemId) =>
                      onChange({
                        ...draft,
                        slots: draft.slots.map((entry, i) => (i === index ? { ...entry, itemId } : entry)),
                      })
                    }
                  >
                    <SelectTrigger className="h-10 w-full min-w-0" aria-label={t("combos.chooseItem")}>
                      <SelectValue placeholder={t("combos.chooseItem")} />
                    </SelectTrigger>
                    <SelectContent>
                      {candidates.map((item) => (
                        <SelectItem
                          key={item.id}
                          value={item.id}
                          disabled={chosen.has(item.id) && item.id !== slot.itemId}
                        >
                          #{item.code}
                          {item.talla ? ` · ${t("tallaLabel")} ${item.talla}` : ""}
                          {item.price != null ? ` · ${COP.format(item.price)}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`slot-price-${index}`} className="text-xs">{t("combos.slotPrice")}</Label>
                  <Input
                    id={`slot-price-${index}`}
                    type="number"
                    min={0}
                    step={1}
                    value={slot.price}
                    onChange={(e) =>
                      onChange({
                        ...draft,
                        slots: draft.slots.map((entry, i) => (i === index ? { ...entry, price: e.target.value } : entry)),
                      })
                    }
                    className="h-10"
                  />
                </div>
              </div>
            ))
          })}

          <div className="rounded-lg bg-forest/10 px-3 py-2 text-sm text-forest" aria-live="polite">
            <p className="font-medium">{t("combos.charged", { price: COP.format(charged) })}</p>
            {separate != null && (
              <p className="text-xs">
                {t("combos.chargedNormal", { price: COP.format(separate) })}
                {separate > charged ? ` · ${t("combos.savings", { amount: COP.format(separate - charged) })}` : ""}
              </p>
            )}
            {charged !== combo.price && (
              <p className="text-xs text-orange-dark">{t("combos.chargedDiffers", { price: COP.format(combo.price) })}</p>
            )}
          </div>
        </fieldset>
      )}
    </div>
  )
}
