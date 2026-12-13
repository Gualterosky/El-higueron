export type StyleKey = "deportiva" | "deportivaProyecto" | "clasicaMixta" | "clasica"

export type MuroRouteMeta = {
  id: `MBS${string}`
  number: number
  level: string
  subLevels?: string[]
  height: string | "Por definir"
  anchors: string | "Por definir"
  styleKey: StyleKey
  image: string
  builders: string
  /** Route node on theCrag (lib/thecrag.ts). Optional: without it no theCrag button is shown. */
  theCragId?: string
}

export const MURO_ROUTES: MuroRouteMeta[] = [
  {
    id: "MBS01",
    number: 1,
    level: "5.10c",
    height: "12m",
    anchors: "9",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Leonardo Pineda & Dann Fonseca",
    theCragId: "12243647943",
  },
  {
    id: "MBS02",
    number: 2,
    level: "5.12b",
    height: "18m",
    anchors: "10",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Miguel Ángel, 5 Jun 2024",
    theCragId: "9753157800",
  },
  {
    id: "MBS03",
    number: 3,
    level: "Proyecto",
    height: "20m",
    anchors: "12",
    styleKey: "deportivaProyecto",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 19 Jun 2024",
    theCragId: "9825290088",
  },
  {
    id: "MBS04",
    number: 4,
    level: "5.9",
    height: "14m",
    anchors: "8",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Leonardo Pineda & Dann Fonseca",
    theCragId: "12244016700",
  },
  {
    id: "MBS05",
    number: 5,
    level: "5.10a",
    height: "14m",
    anchors: "7",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 19 Jun 2024",
    theCragId: "9825294252",
  },
  {
    id: "MBS06",
    number: 6,
    level: "Proyecto",
    height: "28m",
    anchors: "14",
    styleKey: "deportivaProyecto",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 1 Jul 2024",
    theCragId: "9891331746",
  },
  {
    id: "MBS07",
    number: 7,
    level: "5.12b",
    height: "30m",
    anchors: "13",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 2 Jun 2024",
    theCragId: "9753150117",
  },
  {
    id: "MBS08",
    number: 8,
    level: "5.12d",
    height: "33m",
    anchors: "16",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 12 Jun 2024",
    theCragId: "9780889812",
  },
  {
    id: "MBS09",
    number: 9,
    level: "5.13a",
    height: "33m",
    anchors: "15",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 3 Jun 2024",
    theCragId: "9753154626",
  },
  {
    id: "MBS10",
    number: 10,
    level: "5.9",
    height: "14m",
    anchors: "7",
    styleKey: "clasicaMixta",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 4 Ago 2024",
    theCragId: "10083717597",
  },
  {
    id: "MBS11",
    number: 11,
    level: "5.10b",
    height: "14m",
    anchors: "7",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 4 Ago 2024",
    theCragId: "10083796779",
  },
  {
    id: "MBS12",
    number: 12,
    level: "5.11d",
    height: "18m",
    anchors: "13",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Néstor Caro & Juan Hernández, 3 Ago 2024",
    theCragId: "9784980240",
  },
  {
    id: "MBS13",
    number: 13,
    level: "5.11c",
    height: "18m",
    anchors: "12",
    styleKey: "clasicaMixta",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Juan Hernández & Néstor Caro, 6 Sep 2024",
    theCragId: "10260352107",
  },
  {
    id: "MBS14",
    number: 14,
    level: "5.9 / 5.11b",
    subLevels: ["5.9", "5.11b"],
    height: "8-16m",
    anchors: "12",
    styleKey: "deportiva",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Juan Hernández & Néstor Caro, 6 Sep 2024",
    theCragId: "10260356118",
  },
  {
    id: "MBS15",
    number: 15,
    level: "5.9 / 5.11a",
    subLevels: ["5.9", "5.11a"],
    height: "8-14m",
    anchors: "9",
    styleKey: "clasica",
    image: "/placeholder.svg?height=800&width=600",
    builders: "Leonardo Pineda & Dann Fonseca",
    theCragId: "12253944033",
  },
]

export function getMuroRoute(id: string): MuroRouteMeta | undefined {
  return MURO_ROUTES.find((route) => route.id === id)
}

/** Ending of the normal address of a route page: /muro/MBS01-H. The address without it
 *  (/muro/MBS01) is the one printed on the QR codes at the wall: it first asks whether to open
 *  the route on theCrag or on El Higuerón (owner, 2026-12-12; section 17.0). */
export const MURO_ROUTE_PAGE_SUFFIX = "-H"

/** Address of a route page for links inside the site, e.g. "MBS01" → "/muro/MBS01-H".
 *  Never link to /muro/MBS01: that one shows the QR choice. */
export function getMuroRoutePath(id: string): string {
  return `/muro/${id}${MURO_ROUTE_PAGE_SUFFIX}`
}

/** Both addresses of every route: the QR one ("MBS01") and the normal one ("MBS01-H"). */
export function getMuroRouteSlugs(routes: MuroRouteMeta[] = MURO_ROUTES): string[] {
  return routes.flatMap((route) => [route.id, `${route.id}${MURO_ROUTE_PAGE_SUFFIX}`])
}

/** Reads the last part of a route address. "MBS01-H" → normal page, "MBS01" → QR choice,
 *  anything else → null (not found). */
export function parseMuroRouteSlug(
  slug: string,
): { route: MuroRouteMeta; fromQr: boolean } | null {
  const fromQr = !slug.endsWith(MURO_ROUTE_PAGE_SUFFIX)
  const id = fromQr ? slug : slug.slice(0, -MURO_ROUTE_PAGE_SUFFIX.length)
  const route = getMuroRoute(id)
  return route ? { route, fromQr } : null
}

export function padRouteId(number: number): string {
  return `MBS${String(number).padStart(2, "0")}`
}

/** Every selectable route value, including one entry per sub-level (e.g.
 *  "MBS14-5.9" and "MBS14-5.11b" for route MBS14). Shared by the route
 *  selector in AscentForm and by the route filter in the /muro aggregated
 *  publications view, so both stay in sync with MURO_ROUTES. */
export function getMuroRouteOptions(): { value: string; baseId: MuroRouteMeta["id"]; subLevel?: string }[] {
  return MURO_ROUTES.flatMap((route) => {
    if (route.subLevels?.length) {
      return route.subLevels.map((subLevel) => ({
        value: `${route.id}-${subLevel}`,
        baseId: route.id,
        subLevel: subLevel as string | undefined,
      }))
    }
    return [{ value: route.id, baseId: route.id, subLevel: undefined as string | undefined }]
  })
}

/** Strips the "-<subLevel>" suffix from a stored route value, e.g.
 *  "MBS14-5.9" → "MBS14". Used to link back to the route's page and to look
 *  up its metadata/translations, which are keyed by the base route id. */
export function getRouteBaseId(value: string): string {
  const dashIdx = value.indexOf("-")
  return dashIdx === -1 ? value : value.slice(0, dashIdx)
}

/** The sub-level part of a stored route value, if any, e.g. "MBS14-5.9" → "5.9". */
export function getRouteSubLevel(value: string): string | null {
  const dashIdx = value.indexOf("-")
  return dashIdx === -1 ? null : value.slice(dashIdx + 1)
}

/** Grade like "5.10c" as a number that sorts: 5.9 < 5.10a < 5.10b < … < 5.13a. null if it has none. */
function gradeRank(level: string): number | null {
  const match = /^5\.(\d+)([a-d])?$/.exec(level.trim())
  if (!match) return null
  return Number(match[1]) * 10 + (match[2] ? match[2].charCodeAt(0) - 96 : 0)
}

/** Figures of the wall for the cover of /muro: how many routes and from which grade to which. */
export function getMuroSummary(routes: MuroRouteMeta[] = MURO_ROUTES): {
  routes: number
  easiest: string | null
  hardest: string | null
} {
  const graded = routes
    .flatMap((route) => route.subLevels ?? [route.level])
    .map((level) => ({ level, rank: gradeRank(level) }))
    .filter((grade): grade is { level: string; rank: number } => grade.rank !== null)
    .sort((a, b) => a.rank - b.rank)
  return {
    routes: routes.length,
    easiest: graded[0]?.level ?? null,
    hardest: graded.at(-1)?.level ?? null,
  }
}
