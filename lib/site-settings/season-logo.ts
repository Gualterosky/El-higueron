import type { Season } from "@/lib/site-settings/types"

/** Files of each logo. They live in `public/logos/` (section 4.2 of system_architecture.md). */
export const SEASON_LOGOS: Record<Season, { src: string; icon: string; width: number; height: number }> = {
  invierno: { src: "/logos/logo-verde.svg", icon: "/logos/icono-verde.svg", width: 172, height: 204 },
  verano: { src: "/logos/logo-amarillo.svg", icon: "/logos/icono-amarillo.svg", width: 480, height: 636 },
}
