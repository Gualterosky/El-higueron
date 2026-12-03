import type { ReactNode } from "react"
import { SitePhoto } from "@/components/media/site-photo"
import type { PhotoName } from "@/lib/media/photos"

type Props = {
  photo: PhotoName
  title: string
  subtitle: string
  /** Buttons. */
  children: ReactNode
}

/** Last block of the main pages: wide photo with a title and the next step. */
export function PageClosing({ photo, title, subtitle, children }: Props) {
  return (
    <section className="relative flex min-h-[26rem] items-end overflow-clip bg-forest lg:min-h-[34rem]">
      <SitePhoto name={photo} sizes="100vw" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/15" />
      <div className="container relative mx-auto px-4 pb-14 pt-32 lg:px-8 lg:pb-20">
        <div className="reveal max-w-3xl">
          <h2 className="mb-4 text-balance text-3xl text-white md:text-5xl">{title}</h2>
          <p className="font-subtitle mb-8 max-w-2xl text-pretty text-lg text-white/90">{subtitle}</p>
          <div className="flex flex-col gap-3 sm:flex-row">{children}</div>
        </div>
      </div>
    </section>
  )
}

/** Second button of a closing: readable on top of a photo. */
export const CLOSING_OUTLINE_BUTTON = "border-white bg-transparent text-white hover:bg-white hover:text-forest"
