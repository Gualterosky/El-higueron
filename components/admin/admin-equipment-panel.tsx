"use client"

import { useRef, useState, useTransition } from "react"
import { bogotaToday } from "@/lib/date"
import { useTranslations } from "next-intl"
import { useRouter } from "@/i18n/navigation"
import { Loader2, Package, Pencil, Plus, RotateCcw, Trash2, Wrench, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { uploadEquipmentImageAction } from "@/lib/equipos/actions"
import { MAX_IMAGE_BYTES } from "@/lib/storage/image-limits"
import {
  EquipmentItemFilters,
  useEquipmentItemFilters,
} from "@/components/admin/equipment-item-filters"
import { EquipmentDataDashboard } from "@/components/admin/equipment-data-dashboard"
import {
  createEquipmentItemAction,
  updateEquipmentItemAction,
  deleteEquipmentItemAction,
  setEquipmentItemMaintenanceAction,
  createEquipmentItemRentalAction,
  markEquipmentItemRentalReturnedAction,
  cancelEquipmentItemRentalAction,
  type EquipmentItemInput,
  type ItemActionError,
} from "@/lib/equipos/item-actions"
import type { EquipmentItemRow, EquipmentItemRentalRow } from "@/lib/equipos/item-queries"
import {
  EQUIPMENT_ITEM_CATEGORIES,
  isEquipmentItemCategory,
  isEquipmentItemStatus,
} from "@/lib/equipos/types"

type Props = {
  initialItems: EquipmentItemRow[]
  initialRentals: EquipmentItemRentalRow[]
}

export function AdminEquipmentPanel({ initialItems, initialRentals }: Props) {
  const t = useTranslations("Panel.equipment")

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-forest">{t("title")}</h2>
        <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
      </div>

      <Tabs defaultValue="rentals">
        <TabsList>
          <TabsTrigger value="inventory">{t("tabs.inventory")}</TabsTrigger>
          <TabsTrigger value="rentals">{t("tabs.rentals")}</TabsTrigger>
          <TabsTrigger value="history">{t("tabs.history")}</TabsTrigger>
          <TabsTrigger value="data">{t("tabs.data")}</TabsTrigger>
        </TabsList>

        <TabsContent value="inventory" className="mt-6">
          <InventoryTab items={initialItems} rentals={initialRentals} />
        </TabsContent>

        <TabsContent value="rentals" className="mt-6">
          <RentalsTab items={initialItems} rentals={initialRentals} />
        </TabsContent>

        <TabsContent value="history" className="mt-6">
          <HistoryTab rentals={initialRentals} />
        </TabsContent>

        <TabsContent value="data" className="mt-6">
          <EquipmentDataDashboard items={initialItems} rentals={initialRentals} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ── Shared helpers ────────────────────────────────────────────────────────────

/** Runs a server action; if the request itself fails (no internet, server down)
 *  returns an error to show, instead of replacing the panel with the error page. */
async function runAction<T extends { ok: boolean }>(
  action: () => Promise<T>,
): Promise<T | { ok: false; error: "connection" }> {
  try {
    return await action()
  } catch (error) {
    console.error("[equipos] request failed:", error)
    return { ok: false, error: "connection" }
  }
}

function categoryLabelKey(category: string): string {
  return isEquipmentItemCategory(category) ? category : "otros"
}

/** Combina "Categoría + Nombre" para mostrar el nombre visible de un objeto
 *  (ej. "Gatos Sportiva Nago"). Si el nombre está vacío, deja solo la categoría. */
function combinedName(categoryLabel: string, name: string): string {
  const trimmed = name.trim()
  return trimmed ? `${categoryLabel} ${trimmed}` : categoryLabel
}

function StatusBadge({ status }: { status: string }) {
  const t = useTranslations("Panel.equipment")
  const key = isEquipmentItemStatus(status) ? status : "disponible"
  const className =
    key === "disponible"
      ? "border-transparent bg-forest text-white"
      : key === "rentado"
        ? "border-transparent bg-orange text-white"
        : "border-transparent bg-muted text-muted-foreground"

  return <Badge className={className}>{t(`status.${key}`)}</Badge>
}

function formatDate(date: string | null | undefined) {
  if (!date) return "—"
  const [year, month, day] = date.split("-")
  if (!year || !month || !day) return date
  return `${day}/${month}/${year}`
}

const PRICE_FORMATTER = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
})

function ItemThumb({ item }: { item: EquipmentItemRow }) {
  return (
    <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-beige/40">
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async" src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
      ) : (
        <Package className="h-10 w-10 text-forest/50" />
      )}
    </div>
  )
}

// ── Inventory tab ──────────────────────────────────────────────────────────────

function InventoryTab({
  items,
  rentals,
}: {
  items: EquipmentItemRow[]
  rentals: EquipmentItemRentalRow[]
}) {
  const t = useTranslations("Panel.equipment")
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [editItem, setEditItem] = useState<EquipmentItemRow | null>(null)
  const [deleteItem, setDeleteItem] = useState<EquipmentItemRow | null>(null)
  const search = useEquipmentItemFilters(items)

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="gap-2 bg-forest text-white hover:bg-forest/90"
        >
          <Plus className="h-4 w-4" />
          {t("addItem")}
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
          {t("noItems")}
        </p>
      ) : (
        <div className="space-y-3">
          <EquipmentItemFilters state={search} />
          {search.filtered.length === 0 && (
            <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
              {t("search.noResults")}
            </p>
          )}
          {search.filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 p-4"
            >
              <div className="flex items-center gap-3">
                <ItemThumb item={item} />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">#{item.code}</span>
                    <p className="font-medium text-foreground">{combinedName(t(`categories.${categoryLabelKey(item.category)}`), item.name)}</p>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {item.talla && <span>{t("tallaLabel")}: {item.talla}</span>}
                    {item.price != null && (
                      <span className="font-medium text-forest">
                        {t("pricePerDay", { price: PRICE_FORMATTER.format(item.price) })}
                      </span>
                    )}
                    <StatusBadge status={item.status} />
                  </div>
                </div>
              </div>
              <div className="ml-auto flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditItem(item)}
                  aria-label={t("editItem")}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setDeleteItem(item)}
                  aria-label={t("deleteItem")}
                  className="text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Mounted only while open, so each new item starts empty. */}
      {createOpen && (
        <ItemFormDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onSaved={() => {
            setCreateOpen(false)
            router.refresh()
          }}
        />
      )}

      {editItem && (
        <ItemFormDialog
          item={editItem}
          open={!!editItem}
          onOpenChange={(open) => {
            if (!open) setEditItem(null)
          }}
          onSaved={() => {
            setEditItem(null)
            router.refresh()
          }}
        />
      )}

      {deleteItem && (
        <DeleteItemDialog
          item={deleteItem}
          rentalCount={rentals.filter((rental) => rental.itemId === deleteItem.id).length}
          open={!!deleteItem}
          onOpenChange={(open) => {
            if (!open) setDeleteItem(null)
          }}
          onDeleted={() => {
            setDeleteItem(null)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function ItemFormDialog({
  item,
  open,
  onOpenChange,
  onSaved,
}: {
  item?: EquipmentItemRow
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useTranslations("Panel.equipment")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [category, setCategory] = useState<EquipmentItemInput["category"]>(
    (item?.category as EquipmentItemInput["category"]) ?? "otros",
  )
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? "")
  const [isUploading, setIsUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  /** The photo leaves the item when the form is saved; the file stays in R2. */
  function handleRemoveImage() {
    setImageUrl("")
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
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
      console.error("[equipos] image upload failed:", uploadError)
      setError(t("uploadErrors.failed"))
    } finally {
      setIsUploading(false)
    }
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const form = new FormData(event.currentTarget)
    const name = String(form.get("name") ?? "").trim()
    const seqRaw = String(form.get("seq") ?? "").trim()
    const seq = seqRaw === "" ? null : Number(seqRaw)
    const talla = String(form.get("talla") ?? "").trim()
    const priceRaw = String(form.get("price") ?? "").trim()
    const price = priceRaw === "" ? null : Number(priceRaw)

    if (!name) return

    const input: EquipmentItemInput = {
      name,
      category,
      seq: seq != null && Number.isFinite(seq) && seq > 0 ? seq : null,
      talla: talla || null,
      price: price != null && Number.isFinite(price) ? price : null,
      imageUrl: imageUrl || null,
    }

    startTransition(async () => {
      const result = await runAction<{ ok: true } | { ok: false; error: ItemActionError }>(() =>
        item ? updateEquipmentItemAction(item.id, input) : createEquipmentItemAction(input),
      )

      if (!result.ok) {
        setError(t(`errors.${result.error}`))
        return
      }
      toast.success(item ? t("updateSuccess") : t("createSuccess"))
      onSaved()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!isPending) onOpenChange(o) }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? t("editItem") : t("addItem")}</DialogTitle>
          <DialogDescription>{t("formDescription")}</DialogDescription>
        </DialogHeader>

        <form id="item-form" onSubmit={onSubmit} className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="it-seq">{t("form.code")}</Label>
            <Input
              id="it-seq"
              name="seq"
              type="number"
              min={1}
              step={1}
              defaultValue={item?.seq ?? ""}
              placeholder={item ? undefined : t("form.codePlaceholder")}
              className="h-10 font-mono"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="it-name">{t("form.name")}</Label>
            <Input id="it-name" name="name" defaultValue={item?.name} required className="h-10" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="it-category">{t("form.category")}</Label>
            <Select
              value={category}
              onValueChange={(v) => setCategory(v as EquipmentItemInput["category"])}
            >
              <SelectTrigger id="it-category" className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EQUIPMENT_ITEM_CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {t(`categories.${cat}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {(category === "gatos" || category === "botas") && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="it-talla">{t("form.talla")}</Label>
              <Input id="it-talla" name="talla" defaultValue={item?.talla ?? ""} className="h-10" />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="it-price">{t("form.price")}</Label>
            <Input
              id="it-price"
              name="price"
              type="number"
              min={0}
              step={1}
              defaultValue={item?.price ?? ""}
              className="h-10"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="it-image">{t("form.image")}</Label>
            <p className="text-xs text-muted-foreground">{t("form.imageHint")}</p>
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
                id="it-image"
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
                onClick={handleRemoveImage}
                disabled={isUploading || isPending}
                className="gap-1 self-start text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t("form.removeImage")}
              </Button>
            )}
          </div>

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            form="item-form"
            disabled={isPending || isUploading}
            className="bg-forest text-white hover:bg-forest/90"
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteItemDialog({
  item,
  rentalCount,
  open,
  onOpenChange,
  onDeleted,
}: {
  item: EquipmentItemRow
  rentalCount: number
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const t = useTranslations("Panel.equipment")
  const isRented = item.status === "rentado"
  const [step, setStep] = useState(1)
  const [confirmCode, setConfirmCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function reset() {
    setStep(1)
    setConfirmCode("")
  }

  function handleDelete() {
    if (confirmCode !== item.code) return
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => deleteEquipmentItemAction(item.id))
      if (!result.ok) {
        setError(t(`errors.${result.error}`))
        return
      }
      toast.success(t("deleteSuccess"))
      onDeleted()
    })
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        if (!isPending) {
          onOpenChange(o)
          if (!o) reset()
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("deleteItem")}</AlertDialogTitle>
          <AlertDialogDescription>
            {isRented
              ? t("errors.rented")
              : step === 1
                ? t("deleteItemConfirmStep1", {
                    name: combinedName(t(`categories.${categoryLabelKey(item.category)}`), item.name),
                    code: item.code,
                  })
                : t("deleteItemConfirmStep2", { code: item.code })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {!isRented && rentalCount > 0 && (
          <p className="text-sm text-foreground">
            {t("deleteItemKeepsHistory", { count: rentalCount })}
          </p>
        )}

        {step === 2 && (
          <Input
            value={confirmCode}
            onChange={(e) => setConfirmCode(e.target.value)}
            placeholder={item.code}
            className="h-10 font-mono"
          />
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t("cancel")}</AlertDialogCancel>
          {isRented ? null : step === 1 ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => setStep(2)}
              className="text-white"
            >
              {t("continue")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              disabled={isPending || confirmCode !== item.code}
              onClick={handleDelete}
              className="text-white"
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("deleteDefinitively")}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// ── Rentals tab ────────────────────────────────────────────────────────────────

function RentalsTab({
  items,
  rentals,
}: {
  items: EquipmentItemRow[]
  rentals: EquipmentItemRentalRow[]
}) {
  const t = useTranslations("Panel.equipment")
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const search = useEquipmentItemFilters(items)

  const activeRentals = rentals.filter((r) => r.returnedAt === null)

  return (
    <div className="space-y-8">
      <div className="flex justify-end">
        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="gap-2 bg-forest text-white hover:bg-forest/90"
        >
          <Plus className="h-4 w-4" />
          {t("registerRental")}
        </Button>
      </div>

      <div className="space-y-3">
        <h3 className="text-lg font-medium text-forest">{t("activeRentals")}</h3>
        {activeRentals.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
            {t("noActiveRentals")}
          </p>
        ) : (
          <ActiveRentalsTable
            rentals={activeRentals}
            onChanged={router.refresh}
          />
        )}
      </div>

      <div className="space-y-3">
        <h3 className="text-lg font-medium text-forest">{t("inventoryStatus")}</h3>
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
            {t("noItems")}
          </p>
        ) : (
          <div className="space-y-3">
            <EquipmentItemFilters state={search} />
            {search.filtered.length === 0 && (
              <p className="rounded-xl border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
                {t("search.noResults")}
              </p>
            )}
            {search.filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 p-4"
              >
                <div className="flex items-center gap-3">
                  <ItemThumb item={item} />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">#{item.code}</span>
                      <p className="font-medium text-foreground">{combinedName(t(`categories.${categoryLabelKey(item.category)}`), item.name)}</p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {item.talla && <span>{t("tallaLabel")}: {item.talla}</span>}
                      {item.price != null && (
                        <span className="font-medium text-forest">
                          {t("pricePerDay", { price: PRICE_FORMATTER.format(item.price) })}
                        </span>
                      )}
                      <StatusBadge status={item.status} />
                    </div>
                  </div>
                </div>
                <div className="ml-auto flex gap-1">
                  {item.status === "disponible" && (
                    <MaintenanceButton item={item} maintenance onChanged={router.refresh} />
                  )}
                  {item.status === "mantenimiento" && (
                    <MaintenanceButton item={item} maintenance={false} onChanged={router.refresh} />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {createOpen && (
        <RegisterRentalDialog
          items={items}
          open={createOpen}
          onOpenChange={setCreateOpen}
          onCreated={() => {
            setCreateOpen(false)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function MaintenanceButton({
  item,
  maintenance,
  onChanged,
}: {
  item: EquipmentItemRow
  maintenance: boolean
  onChanged: () => void
}) {
  const t = useTranslations("Panel.equipment")
  const [isPending, startTransition] = useTransition()

  function handleClick() {
    startTransition(async () => {
      const result = await runAction(() =>
        setEquipmentItemMaintenanceAction(item.id, maintenance),
      )
      if (result.ok) {
        toast.success(maintenance ? t("maintenanceSuccess") : t("availableSuccess"))
        onChanged()
      } else {
        toast.error(t(`errors.${result.error}`))
      }
    })
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={handleClick}
      className="gap-1"
    >
      <Wrench className="h-3.5 w-3.5" />
      {maintenance ? t("markMaintenance") : t("markAvailable")}
    </Button>
  )
}

function ActiveRentalsTable({
  rentals,
  onChanged,
}: {
  rentals: EquipmentItemRentalRow[]
  onChanged: () => void
}) {
  const t = useTranslations("Panel.equipment")

  return (
    <div className="overflow-x-auto rounded-xl border border-border/60">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.equipment")}</TableHead>
            <TableHead>{t("columns.date")}</TableHead>
            <TableHead>{t("columns.status")}</TableHead>
            <TableHead className="text-right">{t("columns.actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rentals.map((rental) => (
            <TableRow key={rental.id}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-beige/40">
                    {rental.itemImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        loading="lazy"
                        decoding="async"
                        src={rental.itemImageUrl}
                        alt={rental.itemName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-7 w-7 text-forest/50" />
                    )}
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{combinedName(t(`categories.${categoryLabelKey(rental.itemCategory)}`), rental.itemName)}</p>
                    <p className="text-xs text-muted-foreground">
                      #{rental.itemCode}
                      {rental.itemTalla ? ` · ${t("tallaLabel")}: ${rental.itemTalla}` : ""}
                    </p>
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">{formatDate(rental.rentedAt)}</TableCell>
              <TableCell>
                <Badge className="border-transparent bg-orange text-white">{t("status.rentado")}</Badge>
              </TableCell>
              <TableCell className="text-right">
                <RentalRowActions rental={rental} onChanged={onChanged} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function RentalRowActions({
  rental,
  onChanged,
}: {
  rental: EquipmentItemRentalRow
  onChanged: () => void
}) {
  const t = useTranslations("Panel.equipment")
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleReturn() {
    startTransition(async () => {
      const result = await runAction(() => markEquipmentItemRentalReturnedAction(rental.id))
      if (result.ok) {
        toast.success(t("returnSuccess"))
        onChanged()
      } else {
        toast.error(t(`errors.${result.error}`))
      }
    })
  }

  function handleCancel() {
    startTransition(async () => {
      const result = await runAction(() => cancelEquipmentItemRentalAction(rental.id))
      if (result.ok) {
        toast.success(t("cancelRentalSuccess"))
        setConfirmCancel(false)
        onChanged()
      } else {
        toast.error(t(`errors.${result.error}`))
      }
    })
  }

  return (
    <div className="flex justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleReturn}
        disabled={isPending}
        className="gap-1 border-forest/30 text-forest hover:bg-forest/10 hover:text-forest"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        {t("markReturned")}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setConfirmCancel(true)}
        disabled={isPending}
        className="gap-1 text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <X className="h-3.5 w-3.5" />
        {t("cancelRental")}
      </Button>

      <AlertDialog
        open={confirmCancel}
        onOpenChange={(open) => {
          if (!isPending) setConfirmCancel(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("cancelRentalConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("cancelRentalConfirmBody", {
                name: combinedName(
                  t(`categories.${categoryLabelKey(rental.itemCategory)}`),
                  rental.itemName,
                ),
                code: rental.itemCode,
                date: formatDate(rental.rentedAt),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>{t("cancelRentalKeep")}</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleCancel}
              className="text-white"
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("cancelRentalConfirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function RegisterRentalDialog({
  items,
  open,
  onOpenChange,
  onCreated,
}: {
  items: EquipmentItemRow[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: () => void
}) {
  const t = useTranslations("Panel.equipment")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const available = items.filter((item) => item.status === "disponible")
  const search = useEquipmentItemFilters(available)
  // Nothing is preselected: the first item could be rented by mistake.
  const [itemId, setItemId] = useState("")
  const selectedItem = available.find((item) => item.id === itemId)

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const form = new FormData(event.currentTarget)
    const rentedAt = String(form.get("rentedAt") ?? "").trim()

    if (!selectedItem || !rentedAt) return

    startTransition(async () => {
      const result = await runAction(() =>
        createEquipmentItemRentalAction({ itemId: selectedItem.id, rentedAt }),
      )
      if (!result.ok) {
        setError(t(`errors.${result.error}`))
        return
      }
      toast.success(t("registerSuccess"))
      onCreated()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!isPending) onOpenChange(o) }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("registerRental")}</DialogTitle>
          <DialogDescription>{t("registerRentalDescription")}</DialogDescription>
        </DialogHeader>

        <form id="rental-form" onSubmit={onSubmit} className="flex flex-col gap-4 py-2">
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t("form.equipment")}</legend>
            {available.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
                {t("noAvailableItems")}
              </p>
            ) : (
              <>
                <EquipmentItemFilters state={search} showStatus={false} />
                <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border/60 p-1">
                  {search.filtered.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                      {t("search.noResults")}
                    </p>
                  ) : (
                    search.filtered.map((item) => (
                      <label
                        key={item.id}
                        className="flex cursor-pointer items-center gap-3 rounded-md border border-transparent p-2 hover:bg-beige/60 has-[:checked]:border-forest has-[:checked]:bg-forest/10 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
                      >
                        <input
                          type="radio"
                          name="itemId"
                          value={item.id}
                          checked={itemId === item.id}
                          onChange={() => setItemId(item.id)}
                          className="h-4 w-4 shrink-0 accent-forest"
                        />
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-beige">
                          {item.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              loading="lazy"
                              decoding="async"
                              src={item.imageUrl}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package className="h-7 w-7 text-forest/50" />
                          )}
                        </span>
                        <span className="min-w-0 space-y-0.5 text-sm">
                          <span className="block font-mono text-xs text-muted-foreground">
                            #{item.code}
                          </span>
                          <span className="block font-medium text-foreground">
                            {combinedName(t(`categories.${categoryLabelKey(item.category)}`), item.name)}
                          </span>
                          {item.talla ? (
                            <span className="block text-xs text-muted-foreground">
                              {t("tallaLabel")}: {item.talla}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    ))
                  )}
                </div>
                {/* Stays visible when the search hides the chosen item. */}
                <p className="text-sm text-foreground" aria-live="polite">
                  {selectedItem
                    ? t("search.selected", {
                        item: `#${selectedItem.code} ${combinedName(
                          t(`categories.${categoryLabelKey(selectedItem.category)}`),
                          selectedItem.name,
                        )}${selectedItem.talla ? ` · ${t("tallaLabel")} ${selectedItem.talla}` : ""}`,
                      })
                    : t("search.noneSelected")}
                </p>
              </>
            )}
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="r-rentedAt">{t("form.rentedAt")}</Label>
            <Input
              id="r-rentedAt"
              name="rentedAt"
              type="date"
              required
              max={bogotaToday()}
              defaultValue={bogotaToday()}
              className="h-10"
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            form="rental-form"
            disabled={isPending || !selectedItem}
            className="bg-forest text-white hover:bg-forest/90"
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── History tab ────────────────────────────────────────────────────────────────

function HistoryTab({ rentals }: { rentals: EquipmentItemRentalRow[] }) {
  const t = useTranslations("Panel.equipment")

  const grouped = new Map<string, EquipmentItemRentalRow[]>()
  for (const rental of rentals) {
    const list = grouped.get(rental.rentedAt) ?? []
    list.push(rental)
    grouped.set(rental.rentedAt, list)
  }
  const days = Array.from(grouped.entries()).sort((a, b) => b[0].localeCompare(a[0]))

  if (days.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center text-sm text-muted-foreground">
        {t("noHistory")}
      </p>
    )
  }

  return (
    <div className="space-y-8">
      {days.map(([day, dayRentals]) => (
        <div key={day} className="space-y-3">
          <h3 className="text-lg font-medium text-forest">{formatDate(day)}</h3>
          <div className="space-y-3">
            {dayRentals.map((rental) => (
              <div
                key={rental.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-beige/40">
                    {rental.itemImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        loading="lazy"
                        decoding="async"
                        src={rental.itemImageUrl}
                        alt={rental.itemName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-10 w-10 text-forest/50" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">#{rental.itemCode}</span>
                      <p className="font-medium text-foreground">{combinedName(t(`categories.${categoryLabelKey(rental.itemCategory)}`), rental.itemName)}</p>
                    </div>
                    {rental.itemTalla ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t("tallaLabel")}: {rental.itemTalla}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}