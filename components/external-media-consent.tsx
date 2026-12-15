"use client"

import { useSyncExternalStore, type ReactNode } from "react"
import { useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { parseChoice, serializeChoice, type ExternalChoice } from "@/lib/privacy/external-choice"

type Choice = ExternalChoice | null
const STORAGE_KEY = "higueron:external-media:v1"
const CHANGE_EVENT = "higueron:external-media-changed"
let memoryChoice: Choice = null

function subscribe(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      memoryChoice = parseChoice(event.newValue)
      listener()
    }
  }
  window.addEventListener("storage", onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener)
    window.removeEventListener("storage", onStorage)
  }
}

function getChoice(): Choice {
  try {
    return parseChoice(window.localStorage.getItem(STORAGE_KEY)) ?? memoryChoice
  } catch {
    return memoryChoice
  }
}

function setChoice(choice: Exclude<Choice, null>) {
  memoryChoice = choice
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeChoice(choice))
  } catch {
    // Keep the decision for the current tab if storage is unavailable.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

function useChoice() {
  return useSyncExternalStore(subscribe, getChoice, () => null)
}

export function ExternalContentGate({
  provider,
  href,
  children,
  className = "",
}: {
  provider: string
  href: string
  children: ReactNode
  className?: string
}) {
  const choice = useChoice()
  const t = useTranslations("ExternalContent")

  if (choice === "allowed") return <>{children}</>

  return (
    <div className={`flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-forest/20 bg-beige/60 p-6 text-center ${className}`}>
      <p className="text-sm font-semibold text-forest">{t("title", { provider })}</p>
      <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{t("description")}</p>
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
        <button type="button" onClick={() => setChoice("allowed")} className="rounded-lg bg-forest px-4 py-2 font-medium text-white hover:bg-forest/90">
          {t("load")}
        </button>
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-forest underline underline-offset-2">
          {t("openExternal")}
        </a>
      </div>
      <Link href="/politica-de-cookies" className="text-xs text-muted-foreground underline underline-offset-2">
        {t("learnMore")}
      </Link>
    </div>
  )
}

export function ExternalConsentBanner() {
  const choice = useChoice()
  const t = useTranslations("ExternalContent")

  if (choice !== null) return null

  // z-50, not more: it covers the chat and WhatsApp buttons because it comes after them in
  // LayoutShell, and stays under the modals (also z-50, added at the end of <body>). Above a modal
  // it would be visible but dead: Radix turns off the clicks of everything outside the modal.
  return (
    <aside className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-xl border border-forest/30 bg-white p-4 shadow-2xl sm:bottom-5 sm:p-5" aria-label={t("bannerTitle")}>
      <p className="text-sm font-semibold text-forest">{t("bannerTitle")}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("bannerDescription")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setChoice("rejected")} className="rounded-lg border border-forest/40 px-3 py-2 text-xs font-semibold text-forest hover:bg-beige">
          {t("reject")}
        </button>
        <button type="button" onClick={() => setChoice("allowed")} className="rounded-lg bg-forest px-3 py-2 text-xs font-semibold text-white hover:bg-forest/90">
          {t("allow")}
        </button>
        <Link href="/politica-de-cookies#cookie-preferences" className="self-center px-2 text-xs text-forest underline underline-offset-2">
          {t("manage")}
        </Link>
      </div>
    </aside>
  )
}

export function CookiePreferences() {
  const choice = useChoice()
  const t = useTranslations("ExternalContent")

  return (
    <div id="cookie-preferences" className="scroll-mt-24 rounded-xl border border-forest/20 bg-white p-6">
      <h2 className="text-xl font-semibold text-forest">{t("manage")}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{t("status", { choice: t(choice ?? "undecided") })}</p>
      <p className="mt-2 text-xs text-muted-foreground">{t("revocationNote")}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => setChoice("rejected")} className="rounded-lg border border-forest px-4 py-2 text-sm text-forest hover:bg-beige">
          {t("reject")}
        </button>
        <button type="button" onClick={() => setChoice("allowed")} className="rounded-lg bg-forest px-4 py-2 text-sm text-white hover:bg-forest/90">
          {t("allow")}
        </button>
      </div>
    </div>
  )
}
