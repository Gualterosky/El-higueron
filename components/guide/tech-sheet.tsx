import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type TechSheetItem = {
  label: string
  value: ReactNode
}

/** Guidebook-style data row: small caps label over a large value, thin rules between columns.
 *  Shared by wall routes and boulder blocks (system_architecture.md, section 40). */
export function TechSheet({ items, className }: { items: TechSheetItem[]; className?: string }) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 border-t border-foreground/20 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]",
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="border-b border-foreground/10 py-4 pr-4 sm:border-b-0 sm:border-r sm:pl-4 sm:first:pl-0 sm:last:border-r-0"
        >
          <dt className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 font-title text-2xl leading-tight text-forest sm:text-3xl">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
