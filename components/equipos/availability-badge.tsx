import { cn } from "@/lib/utils"

/** Availability label over the photo of the /equipos cards (categories and combos). */
export function AvailabilityBadge({ available, label }: { available: boolean; label: string }) {
  return (
    <span
      className={cn(
        "absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shadow-sm backdrop-blur-sm",
        available ? "bg-forest/90 text-white" : "bg-white/90 text-muted-foreground",
      )}
    >
      <span
        aria-hidden
        className={cn("h-1.5 w-1.5 rounded-full", available ? "bg-emerald-300" : "bg-muted-foreground/50")}
      />
      {label}
    </span>
  )
}
