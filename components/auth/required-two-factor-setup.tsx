"use client"

import { useLocale, useTranslations } from "next-intl"
import { LogOut } from "lucide-react"
import { TwoFactorSetup } from "@/components/auth/two-factor-setup"
import { Button } from "@/components/ui/button"
import { signOut } from "@/lib/auth-client"
import { navigateWithFullReload } from "@/lib/auth/full-reload-navigation"

/** /segundo-paso: no way back to the panel, only to finish or to sign out. */
export function RequiredTwoFactorSetup() {
  const t = useTranslations("TwoFactor.page")
  const locale = useLocale()

  return (
    <div className="flex flex-col gap-4">
      {/* Full load: the session cookie was replaced when the step was turned on. */}
      <TwoFactorSetup onDone={(path) => navigateWithFullReload(locale, path)} />
      <Button
        type="button"
        variant="ghost"
        onClick={async () => {
          try {
            await signOut()
          } finally {
            navigateWithFullReload(locale, "/login")
          }
        }}
      >
        <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
        {t("signOut")}
      </Button>
    </div>
  )
}
