"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import { useTranslations } from "next-intl"
import { Link, usePathname } from "@/i18n/navigation"
import { buttonVariants } from "@/components/ui/button"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination"
import { pageCount, pageItems, type PageInfo } from "@/lib/pagination"
import { cn } from "@/lib/utils"

type Props = PageInfo & {
  /** Other values of the address to keep when changing page (tab, filter…). */
  query?: Record<string, string>
}

/** Page buttons under a panel list. Each page is a link (`?page=2`), so "back" works. */
export function PanelPagination({ total, page, pageSize, query = {} }: Props) {
  const t = useTranslations("Panel.pagination")
  const pathname = usePathname()
  const last = pageCount(total, pageSize)
  if (total === 0) return null

  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const href = (target: number) => ({
    pathname,
    query: target === 1 ? query : { ...query, page: String(target) },
  })
  const link = (active: boolean) =>
    cn(buttonVariants({ variant: active ? "outline" : "ghost", size: "icon" }))

  return (
    <div className="flex flex-col items-center gap-2 pt-2 sm:flex-row sm:justify-between">
      <p className="text-sm text-muted-foreground">{t("showing", { from, to, total })}</p>
      {last > 1 && (
        <Pagination aria-label={t("label")} className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              {page > 1 ? (
                <Link
                  href={href(page - 1)}
                  className={cn(buttonVariants({ variant: "ghost" }), "gap-1 px-2.5")}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:block">{t("previous")}</span>
                </Link>
              ) : null}
            </PaginationItem>
            {pageItems(page, last).map((item, index) => (
              <PaginationItem key={item === "gap" ? `gap-${index}` : item}>
                {item === "gap" ? (
                  <PaginationEllipsis />
                ) : (
                  <Link
                    href={href(item)}
                    aria-current={item === page ? "page" : undefined}
                    aria-label={t("goTo", { page: item })}
                    className={link(item === page)}
                  >
                    {item}
                  </Link>
                )}
              </PaginationItem>
            ))}
            <PaginationItem>
              {page < last ? (
                <Link
                  href={href(page + 1)}
                  className={cn(buttonVariants({ variant: "ghost" }), "gap-1 px-2.5")}
                >
                  <span className="hidden sm:block">{t("next")}</span>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              ) : null}
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  )
}
