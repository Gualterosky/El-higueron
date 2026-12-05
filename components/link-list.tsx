import type { ComponentProps, ReactNode } from "react"
import { ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react"
import { Link } from "@/i18n/navigation"
import { cn } from "@/lib/utils"

type InternalHref = ComponentProps<typeof Link>["href"]

export type LinkListItem = {
  key: string
  label: string
  description: ReactNode
  icon: LucideIcon
} & ({ href: InternalHref; external?: false } | { href: string; external: true })

type Props = {
  items: LinkListItem[]
  className?: string
}

/**
 * Clean list of options (system_architecture.md, section 26.9): a big name on the left, a short
 * description on the right, a line between rows. The whole row is the link.
 */
export function LinkList({ items, className }: Props) {
  return (
    <ul className={cn("border-t border-forest/20", className)}>
      {items.map((item) => {
        const Icon = item.icon
        const Arrow = item.external ? ArrowUpRight : ArrowRight
        const rowClass =
          "group flex items-center gap-4 px-1 py-5 transition-[padding,background-color] duration-300 hover:bg-forest/5 hover:pl-4 focus-visible:bg-forest/5 focus-visible:pl-4 motion-reduce:transition-none md:gap-6 md:py-6"
        const content = (
          <>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-forest/10 text-forest transition-colors group-hover:bg-forest group-hover:text-white">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-6">
              <span className="font-title text-2xl text-forest md:text-3xl">{item.label}</span>
              <span className="text-sm text-muted-foreground sm:ml-auto sm:max-w-xs sm:text-right">
                {item.description}
              </span>
            </span>
            <Arrow
              className="size-5 shrink-0 text-forest transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </>
        )

        return (
          <li key={item.key} className="border-b border-forest/20">
            {item.external ? (
              <a href={item.href} target="_blank" rel="noopener noreferrer" className={rowClass}>
                {content}
              </a>
            ) : (
              <Link href={item.href} className={rowClass}>
                {content}
              </Link>
            )}
          </li>
        )
      })}
    </ul>
  )
}
