"use client"

import { useEffect } from "react"
import { useLocale } from "next-intl"
import { usePathname, useRouter } from "@/i18n/navigation"
import { type Locale } from "@/i18n/routing"
import { useSession } from "@/lib/auth-client"
import {
  getLocalePreferenceAction,
  saveLocalePreferenceAction,
} from "@/lib/auth/locale-preference-actions"
import { rememberUserLocale } from "@/components/language-switcher"

const SYNCED_KEY = "locale-synced-session"

/**
 * Once per sign-in (per tab): the language saved in the account wins over the one of this
 * device, so signing in from another phone or computer opens the site in the language chosen
 * before. An account without a saved language keeps the current one and saves it.
 * Renders nothing; the switcher saves each later change (components/language-switcher.tsx).
 */
export function LocalePreferenceSync() {
  const { data: session } = useSession()
  const locale = useLocale() as Locale
  const pathname = usePathname()
  const router = useRouter()
  const sessionId = session?.session?.id

  useEffect(() => {
    if (!sessionId) return
    try {
      if (sessionStorage.getItem(SYNCED_KEY) === sessionId) return
      sessionStorage.setItem(SYNCED_KEY, sessionId)
    } catch {
      // Storage blocked: it would ask on every page, so do nothing.
      return
    }
    let cancelled = false
    void (async () => {
      const saved = await getLocalePreferenceAction()
      if (cancelled || !saved.ok) return
      if (!saved.locale) {
        await saveLocalePreferenceAction(locale)
      } else if (saved.locale !== locale) {
        rememberUserLocale(saved.locale)
        router.replace(pathname, { locale: saved.locale })
      }
    })()
    return () => {
      cancelled = true
    }
    // Only the sign-in matters: a later language change must not run this again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  return null
}

