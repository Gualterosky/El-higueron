import { ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type Props = {
  /** Full theCrag URL (lib/thecrag.ts). Nothing is rendered without it: never a broken button. */
  href: string | null | undefined
  label: string
  /** Screen-reader note that the link leaves the site, e.g. "(se abre en una pestaña nueva)". */
  newTabLabel: string
  className?: string
}

/** Outgoing link to theCrag. Plain link only: no API, no embed (section 17). */
export function TheCragLink({ href, label, newTabLabel, className }: Props) {
  if (!href) return null
  return (
    <Button
      asChild
      variant="outline"
      className={cn("border-forest text-forest hover:bg-forest hover:text-white", className)}
    >
      <a href={href} target="_blank" rel="noopener noreferrer">
        {label}
        <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
        <span className="sr-only"> {newTabLabel}</span>
      </a>
    </Button>
  )
}
