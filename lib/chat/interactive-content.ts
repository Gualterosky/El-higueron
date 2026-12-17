import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import { MURO_ROUTES, getMuroRoutePath } from "@/lib/muro/routes"
import { BOULDERS } from "@/lib/boulder/boulders"
import { getTheCragAreaUrl } from "@/lib/thecrag"
import { photoUrl } from "@/lib/media/photos"
import {
  DEFAULT_EQUIPMENT_CATEGORIES,
  OTHER_CATEGORY,
  categoryName,
  type EquipmentCategory,
} from "@/lib/equipos/categories"
import { EQUIPMENT_CATEGORY_IMAGES } from "@/lib/equipos/category-images"
import type { ContentSection, HiddenSections } from "@/lib/site-settings/types"
import type { ChatCard, ChatLocale } from "./types"

/**
 * Catálogo curado de tarjetas interactivas del chatbot ("Mr. Gaque").
 *
 * El modelo solo elige IDs de esta lista; el servidor es quien resuelve
 * título, URL e imagen — nunca se aceptan href/src generados por la IA.
 * Las URLs son rutas internas sin prefijo de idioma: el cliente las renderiza
 * con `Link` de `@/i18n/navigation`, que agrega el locale actual.
 * Las imágenes son siempre fotos reales ya publicadas en R2; las fichas del
 * muro usan una foto del sector porque `MURO_ROUTES[].image` sigue siendo un
 * placeholder (ver system_architecture.md sección 8).
 */

export const MAX_CHAT_CARDS = 2

type CardKind = "route" | "boulder" | "equipos" | "section" | "link"

type CatalogEntry = {
  id: string
  /** Sección del sitio a la que apunta; null = no ocultable, siempre permitida. */
  section: ContentSection | null
  href: string
  imageUrl: string | null
  kind: CardKind
  title: string
  /** Contexto extra mostrado al modelo en el listado (dificultad, problemas). */
  hint: string | null
}

type Messages = typeof esMessages

/** Foto del sector Bendito Sea usada en las fichas del muro mientras las
 *  rutas individuales no tienen foto propia (sus `image` son placeholders). */
const MURO_SECTOR_IMAGE = photoUrl("wallSun")

function at(obj: object, key: string): unknown {
  return (obj as Record<string, unknown>)[key]
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null
}

function buildCatalog(locale: ChatLocale): CatalogEntry[] {
  const msgs: Messages = locale === "en" ? enMessages : esMessages
  const entries: CatalogEntry[] = []

  for (const route of MURO_ROUTES) {
    const meta = at(msgs.MuroRoute, route.id) as { routeName?: string } | undefined
    entries.push({
      id: `route-${route.id.toLowerCase()}`,
      section: "muro",
      href: getMuroRoutePath(route.id),
      imageUrl: MURO_SECTOR_IMAGE,
      kind: "route",
      title: str(meta?.routeName) ?? route.id,
      hint: `${route.id} · ${route.level}`,
    })
  }

  for (const boulder of BOULDERS) {
    const meta = at(msgs.BoulderRoute, boulder.id) as
      | { name?: string; problems?: { name?: string }[] }
      | undefined
    const problemNames = (meta?.problems ?? [])
      .map((problem) => str(problem.name))
      .filter((name): name is string => name !== null)
    entries.push({
      id: `boulder-${boulder.id.toLowerCase()}`,
      section: "boulder",
      href: `/boulder/${boulder.id}`,
      imageUrl: boulder.image,
      kind: "boulder",
      title: str(meta?.name) ?? boulder.id,
      hint: [boulder.id, ...problemNames].join(" · "),
    })
  }

  const sections: Omit<CatalogEntry, "hint">[] = [
    {
      id: "sec-escalada",
      section: "escalada",
      href: "/escalada",
      imageUrl: photoUrl("wallTwoClimbers"),
      kind: "section",
      title: msgs.Nav.links.escalada,
    },
    {
      id: "sec-muro",
      section: "muro",
      href: "/muro",
      imageUrl: MURO_SECTOR_IMAGE,
      kind: "section",
      title: msgs.Footer.links.muro,
    },
    {
      id: "sec-boulder",
      section: "boulder",
      href: "/boulder",
      imageUrl: photoUrl("boulderFestival"),
      kind: "section",
      title: msgs.Footer.links.boulder,
    },
    {
      id: "sec-camping",
      section: "camping",
      href: "/camping",
      imageUrl: photoUrl("tentMist"),
      kind: "section",
      title: msgs.Nav.links.camping,
    },
    {
      id: "sec-equipos",
      section: "equipos",
      href: "/equipos",
      imageUrl: photoUrl("wallGroup"),
      kind: "section",
      title: msgs.Nav.links.equipos,
    },
    {
      id: "sec-reservas",
      section: "reservas",
      href: "/reservas",
      imageUrl: photoUrl("tentBlue"),
      kind: "section",
      title: msgs.Footer.links.reservas,
    },
    {
      id: "sec-visita",
      section: "visita",
      href: "/visita",
      imageUrl: photoUrl("wallMountain"),
      kind: "section",
      title: msgs.Nav.links.visita,
    },
    {
      id: "sec-galeria",
      section: "galeria",
      href: "/galeria",
      imageUrl: photoUrl("mountainMist"),
      kind: "section",
      title: msgs.Nav.links.galeria,
    },
    {
      id: "sec-comunidad",
      section: "comunidad",
      href: "/comunidad",
      imageUrl: null,
      kind: "section",
      title: msgs.Nav.links.comunidad,
    },
    {
      id: "sec-guias",
      section: "escalada",
      href: "/escalada#guias-profesionales",
      imageUrl: photoUrl("climberBelayer"),
      kind: "section",
      title: msgs.Escalada.guides.title,
    },
    {
      id: "sec-contacto",
      section: null,
      href: "/contacto",
      imageUrl: null,
      kind: "link",
      title: msgs.Footer.links.contacto,
    },
    {
      id: "sec-el-lugar",
      section: "elLugar",
      href: "/el-lugar",
      imageUrl: photoUrl("mountainDog"),
      kind: "link",
      title: msgs.Footer.links.elLugar,
    },
    {
      id: "sec-tarifas",
      section: "tarifas",
      href: "/tarifas",
      imageUrl: null,
      kind: "link",
      title: msgs.Footer.links.tarifas,
    },
  ]

  return [...entries, ...sections.map((entry) => ({ ...entry, hint: null }))]
}

const catalogCache = new Map<ChatLocale, CatalogEntry[]>()

/** Everything but the equipment is fixed; the categories are edited from the panel. */
export function getChatCardsCatalog(
  locale: ChatLocale,
  categories: readonly EquipmentCategory[] = DEFAULT_EQUIPMENT_CATEGORIES,
): CatalogEntry[] {
  let catalog = catalogCache.get(locale)
  if (!catalog) {
    catalog = buildCatalog(locale)
    catalogCache.set(locale, catalog)
  }
  const equipment = categories
    .filter((category) => category.id !== OTHER_CATEGORY)
    .map((category): CatalogEntry => ({
      id: `equipo-${category.id}`,
      section: "equipos",
      href: "/equipos",
      imageUrl: EQUIPMENT_CATEGORY_IMAGES[category.id] ?? null,
      kind: "equipos",
      title: categoryName(categories, category.id, locale),
      hint: null,
    }))
  return [...catalog, ...equipment]
}

/** Up-to-date route facts for the answer prompt. The legacy memory file has
 *  some lengths/bolt counts that disagree with the actual route pages. */
export function buildChatClimbingFacts(locale: ChatLocale): string {
  const msgs: Messages = locale === "en" ? enMessages : esMessages
  const unknown = locale === "en" ? "not recorded" : "por definir"
  const names = new Map(getChatCardsCatalog(locale).map(({ id, title }) => [id, title]))

  const routes = MURO_ROUTES.map((route) => {
    const title = names.get(`route-${route.id.toLowerCase()}`) ?? route.id
    return `${route.id} ${title}: ${route.level}, ${route.height === "Por definir" ? unknown : route.height}, ${route.anchors === "Por definir" ? unknown : route.anchors} ${locale === "en" ? "bolts" : "chapas"}`
  })
  const blocks = BOULDERS.map((block) => {
    const meta = at(msgs.BoulderRoute, block.id) as { problems?: { name?: string }[] } | undefined
    const problems = block.problems.map((problem, i) => {
      const name = str(meta?.problems?.[i]?.name) ?? problem.id
      return `${name} (${problem.level})`
    })
    return `${block.id} ${names.get(`boulder-${block.id.toLowerCase()}`) ?? block.id}: ${problems.join(", ")}`
  })

  const theCrag =
    locale === "en"
      ? `The wall and the boulder zone are also listed on theCrag (climbing guide and logbook), where climbers can log their ascents. Wall: ${getTheCragAreaUrl("muro", "en")} · Boulder: ${getTheCragAreaUrl("boulder", "en")}`
      : `El muro y la zona de boulder también están en theCrag (guía y logbook de escalada), donde los escaladores registran sus ascensos. Muro: ${getTheCragAreaUrl("muro", "es")} · Boulder: ${getTheCragAreaUrl("boulder", "es")}`

  return [...routes, ...blocks, theCrag].join("\n")
}

function ctaLabelFor(kind: CardKind, msgs: Messages): string {
  switch (kind) {
    case "route":
      return msgs.Chat.cards.ctaRoute
    case "boulder":
      return msgs.Chat.cards.ctaBoulder
    case "equipos":
      return msgs.Chat.cards.ctaEquipos
    case "link":
      return msgs.Chat.cards.ctaLink
    default:
      return msgs.Chat.cards.ctaSection
  }
}

/** Listado compacto `id — título (pista)` que se inyecta al system prompt para
 *  que el modelo elija tarjetas. Solo incluye secciones visibles. */
export function buildCardsCatalogPrompt(
  locale: ChatLocale,
  hiddenSections?: HiddenSections,
  categories?: readonly EquipmentCategory[],
): string {
  return getChatCardsCatalog(locale, categories)
    .filter((entry) => !entry.section || !hiddenSections?.[entry.section])
    .map((entry) => `- ${entry.id}: ${entry.title}${entry.hint ? ` (${entry.hint})` : ""}`)
    .join("\n")
}

/** Resuelve los IDs que devolvió el modelo a tarjetas concretas: deduplica,
 *  descarta IDs desconocidos y secciones ocultas, y limita a MAX_CHAT_CARDS. */
export function resolveChatCards(
  cardIds: unknown,
  locale: ChatLocale,
  hiddenSections?: HiddenSections,
  categories?: readonly EquipmentCategory[],
): ChatCard[] {
  if (!Array.isArray(cardIds)) return []

  const msgs: Messages = locale === "en" ? enMessages : esMessages
  const byId = new Map(getChatCardsCatalog(locale, categories).map((entry) => [entry.id, entry]))
  const seenIds = new Set<string>()
  const seenHrefs = new Set<string>()
  const cards: ChatCard[] = []

  for (const raw of cardIds) {
    if (typeof raw !== "string") continue
    const entry = byId.get(raw.trim().toLowerCase())
    if (!entry || seenIds.has(entry.id) || seenHrefs.has(entry.href)) continue
    if (entry.section && hiddenSections?.[entry.section]) continue
    seenIds.add(entry.id)
    seenHrefs.add(entry.href)
    cards.push({
      id: entry.id,
      title: entry.title,
      href: entry.href,
      imageUrl: entry.imageUrl,
      imageAlt: entry.title,
      ctaLabel: ctaLabelFor(entry.kind, msgs),
    })
    if (cards.length >= MAX_CHAT_CARDS) break
  }

  return cards
}
