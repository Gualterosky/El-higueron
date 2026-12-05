"use client"

import { MessageCircle } from "lucide-react"
import { useTranslations } from "next-intl"
import { whatsappUrl } from "@/lib/legal-info"

export function WhatsAppButton() {
  const t = useTranslations("WhatsApp")

  return (
    <a
      href={whatsappUrl(t("prefill"))}
      target="_blank"
      rel="noopener noreferrer"
      className="group fixed bottom-[104px] right-6 z-50 flex h-14 w-14 items-center justify-center"
      aria-label={t("aria")}
    >
      <span className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 translate-x-2 scale-95 whitespace-nowrap rounded-full bg-stone-900/90 px-3.5 py-2 text-xs font-medium text-white opacity-0 shadow-lg backdrop-blur-sm transition-all duration-200 group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100">
        {t("tooltip")}
        <span className="absolute -right-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-stone-900/90" />
      </span>

      <span className="absolute inset-0 rounded-full bg-whatsapp animate-pulse-ring" />

      <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#14934a] via-whatsapp to-whatsapp-dark text-white shadow-lg shadow-whatsapp-dark/30 ring-1 ring-white/30 transition-transform duration-300 group-hover:scale-110 group-active:scale-95">
        <MessageCircle className="h-7 w-7 drop-shadow-sm" strokeWidth={2.25} />
      </span>
    </a>
  )
}
