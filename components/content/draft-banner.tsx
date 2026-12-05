import { AlertTriangle } from "lucide-react"

/** Yellow strip on pages that are still a draft (system_architecture.md, section 26.10). */
export function DraftBanner({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-b border-[#e8cf86] bg-[#fff0c9]">
      <div className="container mx-auto flex items-center justify-center gap-2 px-4 py-3 text-center lg:px-8">
        <AlertTriangle className="size-4 shrink-0 text-[#5c4100]" aria-hidden="true" />
        <p className="text-sm font-semibold text-[#5c4100]">{children}</p>
      </div>
    </div>
  )
}
