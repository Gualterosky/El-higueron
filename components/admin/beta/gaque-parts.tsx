"use client"

import { createContext, useContext, useState } from "react"
import Image from "next/image"
import { useLocale, useTranslations } from "next-intl"
import type { BetaError, BetaMeta, BetaResult } from "@/lib/clima/beta-actions"
import { runAction } from "@/lib/client/run-action"
import { cn } from "@/lib/utils"

/** What every tool of Mr. Gaque shares: the counter of the day, errors, waiting and cost. */

type GaqueContextValue = { hasKey: boolean; onUsed: (used: number | null) => void }

export const GaqueContext = createContext<GaqueContextValue>({ hasKey: false, onUsed: () => {} })

type ToolError = BetaError | "connection"

/** One question at a time; the last answer stays on screen while the next one arrives. */
export function useGaque<T>() {
  const { hasKey, onUsed } = useContext(GaqueContext)
  const [state, setState] = useState<{ data: T; meta: BetaMeta } | null>(null)
  const [error, setError] = useState<ToolError | null>(null)
  const [pending, setPending] = useState(false)

  async function run(action: () => Promise<BetaResult<T>>): Promise<T | null> {
    if (pending) return null
    setPending(true)
    setError(null)
    const result = await runAction(action)
    setPending(false)
    if (!result.ok) {
      setError(result.error)
      return null
    }
    setState({ data: result.data, meta: result.meta })
    onUsed(result.meta.used)
    return result.data
  }

  function reset() {
    setState(null)
    setError(null)
  }

  return { data: state?.data ?? null, meta: state?.meta ?? null, error, pending, disabled: pending || !hasKey, run, reset }
}

/** Below each tool: what is happening, what went wrong or what the answer cost. */
export function GaqueStatus({ error, pending, meta }: { error: ToolError | null; pending: boolean; meta: BetaMeta | null }) {
  const t = useTranslations("Panel.beta.gaque")
  const locale = useLocale()
  const usage = meta?.usage
  const number = (value: number, digits = 0) =>
    new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CO", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
  return (
    <div aria-live="polite" className="text-sm">
      {pending ? (
        <p className="text-base text-forest motion-safe:animate-pulse">{t("writing")}</p>
      ) : error ? (
        <p className="rounded-lg border border-orange-dark bg-white px-4 py-3 text-base text-orange-dark">{t(`errors.${error}`)}</p>
      ) : meta ? (
        <p className="text-muted-foreground">
          {usage ? t("cost", { usd: number(usage.usd, 5), input: number(usage.input), output: number(usage.output) }) : t("free")}
        </p>
      ) : null}
    </div>
  )
}

/** Answers used today, and the warning when the server cannot ask for more. */
export function GaqueCounter({ used, limit, hasKey }: { used: number | null; limit: number; hasKey: boolean }) {
  const t = useTranslations("Panel.beta.gaque")
  return (
    <>
      <p className="font-semibold text-forest tabular-nums">
        {used === null ? t("counterUnknown", { limit }) : t("counter", { used, limit })}
      </p>
      {!hasKey && <p className="rounded-lg bg-[#ffd9a8] px-4 py-3 text-[#3d1d00]">{t("noKey")}</p>}
    </>
  )
}

/** Something Mr. Gaque says, with his logo. */
export function GaqueSays({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-4", className)}>
      <Image src="/logos/logo-amarillo.svg" alt="" width={44} height={44} className="size-11 shrink-0 rounded-full bg-forest object-contain p-1.5" />
      <div className="min-w-0 flex-1 space-y-3 text-lg leading-relaxed">{children}</div>
    </div>
  )
}

export const FIELD = "w-full rounded-lg border-2 border-forest/40 bg-white px-4 py-3 text-base leading-relaxed outline-none focus-visible:border-orange-dark focus-visible:ring-2 focus-visible:ring-orange"
