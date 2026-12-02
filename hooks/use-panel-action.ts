"use client"

import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { runAction, type ConnectionFailure } from "@/lib/client/run-action"

/** Runs a panel action and shows a notice when it fails, whatever the reason. */
export function usePanelAction() {
  const t = useTranslations("ErrorPage")

  return async function run<T extends { ok: boolean }>(
    action: () => Promise<T>,
  ): Promise<T | ConnectionFailure> {
    const result = await runAction(action)
    if (!result.ok) {
      const lostConnection = "error" in result && result.error === "connection"
      toast.error(t(lostConnection ? "connection" : "actionFailed"))
    }
    return result
  }
}
