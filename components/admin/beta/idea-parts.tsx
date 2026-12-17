"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import type { BetaIdeaError } from "@/lib/beta/actions"
import { runAction } from "@/lib/client/run-action"
import { BetaHeader } from "./beta-parts"

/** Pieces shared by the Beta ideas (system_architecture.md, section 45). */

export type IdeaPage =
  | "libreta" | "tips" | "who" | "plan" | "gift" | "pass"
  | "parking" | "calendar" | "minga" | "family" | "group" | "nearby" | "trails" | "passport"

export function IdeaHeader({ page }: { page: IdeaPage }) {
  const t = useTranslations("Panel.beta.ideas")
  return <BetaHeader title={t(`${page}.title`)} lead={t(`${page}.lead`)} />
}

/** The tables of migration 0058 are not in the database yet. */
export function NoIdeaData() {
  const t = useTranslations("Panel.beta.ideas.common")
  return (
    <p role="status" className="rounded-xl bg-[#ffd9a8] px-5 py-4 text-[#3d1d00]">
      {t("noData")}
    </p>
  )
}

type IdeaFailure = BetaIdeaError | "connection"

/** One request at a time: while it runs the buttons wait, and when it fails the reason is shown. */
export function useIdeaAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<IdeaFailure | null>(null)

  async function run<T extends { ok: boolean; error?: IdeaFailure }>(action: () => Promise<T>): Promise<T | null> {
    if (pending) return null
    setPending(true)
    setError(null)
    const result = await runAction(action)
    setPending(false)
    if (!result.ok) {
      setError(("error" in result && result.error) || "failed")
      return null
    }
    return result as T
  }

  return { run, pending, error, clearError: () => setError(null) }
}

export function IdeaError({ error }: { error: IdeaFailure | null }) {
  const t = useTranslations("Panel.beta.ideas.common.errors")
  if (!error) return null
  return (
    <p role="alert" className="rounded-lg border border-orange-dark bg-white px-4 py-3 text-base text-orange-dark">
      {t(error)}
    </p>
  )
}

/** Same look for every text field of the Beta ideas. */
export const FIELD =
  "min-h-11 w-full rounded-lg border border-forest/35 bg-white px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
