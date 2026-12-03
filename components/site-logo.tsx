"use client"

import { createContext, useContext } from "react"
import Image from "next/image"
import { SEASON_LOGOS } from "@/lib/site-settings/season-logo"
import { DEFAULT_SEASON, type Season } from "@/lib/site-settings/types"

const SeasonContext = createContext<Season>(DEFAULT_SEASON)

/** Makes the season chosen in the admin panel available to every logo of the site. */
export function SeasonProvider({
  season,
  children,
}: {
  season: Season
  children: React.ReactNode
}) {
  return <SeasonContext.Provider value={season}>{children}</SeasonContext.Provider>
}

/** Logo of the current season, or of a given one for previews. */
export function SiteLogo({
  season,
  alt,
  className,
  priority,
}: {
  season?: Season
  alt: string
  className?: string
  priority?: boolean
}) {
  const current = useContext(SeasonContext)
  const logo = SEASON_LOGOS[season ?? current]

  return (
    <Image
      src={logo.src}
      alt={alt}
      width={logo.width}
      height={logo.height}
      className={className}
      priority={priority}
    />
  )
}
