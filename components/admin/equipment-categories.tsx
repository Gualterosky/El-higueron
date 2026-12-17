"use client"

import { useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useRouter } from "@/i18n/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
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
import { useEquipmentCategories } from "@/components/admin/equipment-categories-context"
import { runAction } from "@/lib/client/run-action"
import {
  CATEGORY_NAME_MAX_LENGTH,
  OTHER_CATEGORY,
  isDefaultCategory,
  type EquipmentCategory,
} from "@/lib/equipos/categories"
import {
  createEquipmentCategoryAction,
  deleteEquipmentCategoryAction,
  updateEquipmentCategoryAction,
} from "@/lib/equipos/category-actions"
import type { EquipmentItemRow } from "@/lib/equipos/item-queries"

/** Small settings dialog of the Inventory tab (section 6.b.4 of system_architecture.md). */
export function EquipmentCategoriesDialog({
  items,
  onClose,
}: {
  items: EquipmentItemRow[]
  onClose: () => void
}) {
  const t = useTranslations("Panel.equipment.categoryManager")
  const router = useRouter()
  const { categories } = useEquipmentCategories()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<EquipmentCategory | null>(null)
  const [deleting, setDeleting] = useState<EquipmentCategory | null>(null)

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("open")}</DialogTitle>
          <DialogDescription>{t("intro")}</DialogDescription>
        </DialogHeader>

      <ul className="max-h-[50vh] divide-y divide-border/60 overflow-y-auto">
        {categories.map((category) => {
          const count = items.filter((item) => item.category === category.id).length
          return (
            <li
              key={category.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-foreground">{category.name}</p>
                  {category.hasSizes && <Badge variant="outline">{t("withSizes")}</Badge>}
                  {category.id === OTHER_CATEGORY && <Badge variant="outline">{t("notPublic")}</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("english", { name: category.nameEn || category.name })} · {t("itemCount", { count })}
                </p>
              </div>
              <div className="flex shrink-0 items-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditing(category)}
                  aria-label={t("editNamed", { name: category.name })}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                {!isDefaultCategory(category.id) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleting(category)}
                    aria-label={t("deleteNamed", { name: category.name })}
                    className="text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => setCreating(true)}
        className="gap-1.5 justify-self-start"
      >
        <Plus className="h-3.5 w-3.5" />
        {t("add")}
      </Button>

      {(creating || editing) && (
        <CategoryFormDialog
          category={editing ?? undefined}
          onClose={() => {
            setCreating(false)
            setEditing(null)
          }}
          onSaved={router.refresh}
        />
      )}
      {deleting && (
        <DeleteCategoryDialog category={deleting} onClose={() => setDeleting(null)} onDeleted={router.refresh} />
      )}
      </DialogContent>
    </Dialog>
  )
}

function CategoryFormDialog({
  category,
  onClose,
  onSaved,
}: {
  category?: EquipmentCategory
  onClose: () => void
  onSaved: () => void
}) {
  const t = useTranslations("Panel.equipment.categoryManager")
  const tPanel = useTranslations("Panel.equipment")
  const [name, setName] = useState(category?.name ?? "")
  const [nameEn, setNameEn] = useState(category?.nameEn ?? "")
  const [hasSizes, setHasSizes] = useState(category?.hasSizes ?? false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const input = { name: name.trim(), nameEn: nameEn.trim(), hasSizes }
    startTransition(async () => {
      const result = await runAction(() =>
        category ? updateEquipmentCategoryAction(category.id, input) : createEquipmentCategoryAction(input),
      )
      if (!result.ok) {
        setError(t(`errors.${result.error}`))
        return
      }
      toast.success(category ? t("updateSuccess") : t("createSuccess"))
      onSaved()
      onClose()
    })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !isPending) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{category ? t("edit") : t("add")}</DialogTitle>
          <DialogDescription>{category ? t("editDescription") : t("addDescription")}</DialogDescription>
        </DialogHeader>
        <form id="category-form" onSubmit={onSubmit} className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cat-name">{t("name")}</Label>
            <Input
              id="cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("namePlaceholder")}
              required
              minLength={2}
              maxLength={CATEGORY_NAME_MAX_LENGTH}
              className="h-10"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cat-name-en">{t("nameEn")}</Label>
            <Input
              id="cat-name-en"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              maxLength={CATEGORY_NAME_MAX_LENGTH}
              aria-describedby="cat-name-en-hint"
              className="h-10"
            />
            <p id="cat-name-en-hint" className="text-xs text-muted-foreground">{t("nameEnHint")}</p>
          </div>
          <div className="flex items-start gap-2">
            <Switch id="cat-sizes" checked={hasSizes} onCheckedChange={setHasSizes} className="mt-0.5" />
            <div>
              <Label htmlFor="cat-sizes" className="cursor-pointer text-sm">{t("hasSizes")}</Label>
              <p className="text-xs text-muted-foreground">{t("hasSizesHint")}</p>
            </div>
          </div>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
            {tPanel("cancel")}
          </Button>
          <Button type="submit" form="category-form" disabled={isPending} className="bg-forest text-white hover:bg-forest/90">
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {tPanel("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteCategoryDialog({
  category,
  onClose,
  onDeleted,
}: {
  category: EquipmentCategory
  onClose: () => void
  onDeleted: () => void
}) {
  const t = useTranslations("Panel.equipment.categoryManager")
  const tPanel = useTranslations("Panel.equipment")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => deleteEquipmentCategoryAction(category.id))
      if (!result.ok) {
        setError(t(`errors.${result.error}`))
        return
      }
      toast.success(t("deleteSuccess"))
      onDeleted()
      onClose()
    })
  }

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !isPending) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("delete")}</AlertDialogTitle>
          <AlertDialogDescription>{t("deleteConfirm", { name: category.name })}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{tPanel("cancel")}</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={isPending} onClick={handleDelete} className="text-white">
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {tPanel("deleteDefinitively")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
