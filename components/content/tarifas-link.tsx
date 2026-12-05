import { ArrowRight, Receipt } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { getHiddenSections } from "@/lib/site-settings"
import { cn } from "@/lib/utils"

/**
 * "Ver todas las tarifas", for pages that show a price. It disappears with the page when
 * Tarifas is turned off in the panel (system_architecture.md, 26.14).
 */
export async function TarifasLink({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  const [t, hidden] = await Promise.all([getTranslations("Tarifas"), getHiddenSections()])
  if (hidden.tarifas) return null

  return (
    <Link
      href="/tarifas"
      className={cn(
        "inline-flex items-center gap-2 font-semibold underline underline-offset-4 transition-colors",
        tone === "light" ? "text-white hover:text-white/80" : "text-forest hover:text-forest/80",
        className,
      )}
    >
      <Receipt className="size-4" aria-hidden="true" />
      {t("linkAll")}
      <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  )
}
