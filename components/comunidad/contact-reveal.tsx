"use client"

import { useState, useTransition } from "react"
import { Phone } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { revealCommunityContactAction } from "@/lib/comunidad/post-actions"
import { runAction } from "@/lib/client/run-action"

/** Click-to-reveal contact info: it is not in the page. The click asks the server for it
 *  (revealCommunityContactAction), which limits how many a connection can read. It is still
 *  public to any visitor who asks — see system_architecture.md for the privacy trade-off
 *  that makes this different from every other post family, where contact info is never
 *  shown publicly at all. */
export function ContactReveal({ postId }: { postId: string }) {
  const t = useTranslations("Comunidad.feed")
  const [contactInfo, setContactInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function reveal() {
    setError(null)
    startTransition(async () => {
      const result = await runAction(() => revealCommunityContactAction(postId))
      if (result.ok) return setContactInfo(result.contactInfo)
      setError(
        result.error === "rate_limited" ? t("contactRateLimited") : result.error === "not_available" ? t("contactUnavailable") : t("contactFailed"),
      )
    })
  }

  if (contactInfo) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-forest">
        <Phone className="h-3.5 w-3.5" />
        {contactInfo}
      </p>
    )
  }

  return (
    <div className="space-y-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={isPending}
        className="border-forest/40 text-forest hover:bg-forest/10 hover:text-forest"
        onClick={reveal}
      >
        <Phone className="h-3.5 w-3.5" />
        {t("contactButton")}
      </Button>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
