"use client"

import { useTranslations } from "next-intl"
import { MessageCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { PhoneCodeView } from "@/lib/auth/phone-code-view"
import { formatPhoneDisplay } from "@/lib/contacts/normalize"

/**
 * The code to send from the person's WhatsApp to the business number. The team checks
 * it by hand in the panel (system_architecture.md 35): nothing here waits for it.
 */
export function PhoneCodeCard({ view }: { view: PhoneCodeView }) {
  const t = useTranslations("WhatsAppCode")

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {t("intro", { phone: formatPhoneDisplay(view.phone) })}
      </p>

      <div className="rounded-xl border border-border/60 bg-beige/30 px-4 py-3 text-center">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">{t("codeLabel")}</p>
        <p className="font-mono text-2xl tracking-[0.3em] text-forest">{view.code}</p>
      </div>

      <Button asChild className="h-11 w-full bg-[#1f8f4e] text-white hover:bg-[#1f8f4e]/90">
        <a href={view.link} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("open")}
        </a>
      </Button>
      <p className="text-sm text-muted-foreground">{t("steps")}</p>

      {/* On a computer the button opens WhatsApp Web; the phone can scan this instead. */}
      <div className="hidden flex-col items-center gap-2 sm:flex">
        {/* eslint-disable-next-line @next/next/no-img-element -- data URL made on the server */}
        <img src={view.qrImage} alt={t("qrAlt")} width={168} height={168} className="rounded-lg bg-white p-1" />
        <p className="text-center text-xs text-muted-foreground">{t("qrHelp")}</p>
      </div>

      <p className="text-sm text-foreground">{t("review")}</p>
      <p className="text-xs text-muted-foreground">{t("otherNumber")}</p>
    </div>
  )
}
