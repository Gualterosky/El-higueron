"use client"

import { useState } from "react"
import { ExternalLink, Mountain } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useRouter } from "@/i18n/navigation"

type Props = {
  /** Normal page of the route with the quick card, e.g. "/muro/MBS01-H?vista=pared". */
  higueronPath: string
  /** Page of the route on theCrag (getTheCragUrl). */
  theCragUrl: string
  /** Already translated on the server, so no messages have to reach the browser. */
  texts: {
    title: string
    description: string
    theCrag: string
    theCragHint: string
    higueron: React.ReactNode
    higueronHint: string
  }
}

/**
 * Window shown on /muro/MBS01, the address on the QR codes at the wall (section 17.0).
 * theCrag leaves the site in the same tab; El Higuerón (or closing the window) moves to
 * /muro/MBS01-H. `replace` keeps the QR address out of the history, so "back" does not
 * bring the window again.
 */
export function RouteQrChoice({ higueronPath, theCragUrl, texts }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(true)

  function stayOnSite() {
    setOpen(false)
    router.replace(higueronPath, { scroll: false })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : stayOnSite())}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader className="items-center text-center sm:text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-forest">
            <Mountain className="h-6 w-6 text-white" aria-hidden="true" />
          </div>
          <DialogTitle className="font-title text-2xl font-normal">{texts.title}</DialogTitle>
          <DialogDescription>{texts.description}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <Button asChild size="lg" className="h-auto flex-col gap-1 bg-orange py-3 text-white hover:bg-orange-dark">
            <a href={theCragUrl} rel="noopener noreferrer">
              <span className="inline-flex items-center gap-2">
                {texts.theCrag}
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-xs font-normal text-white/90">{texts.theCragHint}</span>
            </a>
          </Button>

          <Button
            size="lg"
            variant="outline"
            className="h-auto flex-col gap-1 border-forest py-3 text-forest hover:bg-forest hover:text-white"
            onClick={stayOnSite}
          >
            <span>{texts.higueron}</span>
            <span className="text-xs font-normal opacity-80">{texts.higueronHint}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
