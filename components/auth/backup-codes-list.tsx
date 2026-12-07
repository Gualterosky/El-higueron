"use client"

import { useId, useState } from "react"
import { useTranslations } from "next-intl"
import { Copy, Download } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"

type Props = {
  codes: string[]
  /** Text of the button that closes the list. It is enabled once they say they saved them. */
  doneLabel: string
  onDone: () => void
}

/** The 10 backup codes, shown once. Each one works a single time instead of the app. */
export function BackupCodesList({ codes, doneLabel, onDone }: Props) {
  const t = useTranslations("TwoFactor.codes")
  const checkId = useId()
  const [saved, setSaved] = useState(false)
  const text = `${t("fileTitle")}\n\n${codes.join("\n")}\n`

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t("copied"))
    } catch {
      toast.error(t("copyFailed"))
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "el-higueron-codigos-de-respaldo.txt"
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-1">
        <p className="font-medium text-foreground">{t("title")}</p>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
        <p className="text-sm font-medium text-destructive">{t("once")}</p>
      </div>

      <ul
        aria-label={t("title")}
        className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-beige/50 p-4 font-mono text-sm text-forest"
      >
        {codes.map((code) => (
          <li key={code} className="select-all text-center">
            {code}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={copy}>
          <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("copy")}
        </Button>
        <Button type="button" variant="outline" onClick={download}>
          <Download className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("download")}
        </Button>
      </div>

      <div className="flex items-start gap-2">
        <Checkbox id={checkId} checked={saved} onCheckedChange={(value) => setSaved(value === true)} />
        <Label htmlFor={checkId} className="cursor-pointer text-sm font-normal leading-snug">
          {t("savedCheck")}
        </Label>
      </div>

      <Button
        type="button"
        disabled={!saved}
        onClick={onDone}
        className="bg-forest text-white hover:bg-forest/90"
      >
        {doneLabel}
      </Button>
    </div>
  )
}
