"use client"

import { useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"

export type PrivacyPurpose = "registro" | "reserva" | "publicacion" | "respuesta" | "comunidad" | "chat"

export function PrivacyConsentField({
  id,
  checked,
  onChange,
  purpose,
  publicContact = false,
  error,
}: {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
  purpose: PrivacyPurpose
  publicContact?: boolean
  error?: string
}) {
  const t = useTranslations("PrivacyConsent")

  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-3 rounded-lg border border-forest/20 bg-forest/5 p-3">
        <input
          type="checkbox"
          id={id}
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-1 h-4 w-4 shrink-0 accent-forest"
        />
        <span className="text-xs leading-relaxed text-foreground">
          <label htmlFor={id}>
            {publicContact ? t("publicContact") : t("authorization", { purpose: t(`purposes.${purpose}`) })}
          </label>{" "}
          <Link
            href="/politica-de-privacidad"
            className="font-semibold text-forest underline underline-offset-2"
          >
            {t("policyLink")}
          </Link>
          {purpose === "reserva" && !publicContact ? (
            <>
              {" "}{t("and")}{" "}
              <Link href="/terminos-y-condiciones" className="font-semibold text-forest underline underline-offset-2">
                {t("termsLink")}
              </Link>
              {", "}{t("and")}{" "}
              <Link href="/politica-de-reembolsos" className="font-semibold text-forest underline underline-offset-2">
                {t("refundsLink")}
              </Link>
              .
            </>
          ) : "."}
        </span>
      </div>
      {error ? <p id={`${id}-error`} className="text-xs text-destructive" role="alert">{error}</p> : null}
    </div>
  )
}
