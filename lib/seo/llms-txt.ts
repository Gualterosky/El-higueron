import { LEGAL_INFO } from "@/lib/legal-info"
import { RENTAL_TENT } from "@/lib/equipos/types"
import { visiblePublicPages } from "@/lib/seo/public-pages"
import type { HiddenSections, OpeningHours, SitePrices } from "@/lib/site-settings/types"

/**
 * /llms.txt: a short guide to the site for AI assistants (llmstxt.org format: a title, a summary
 * in a quote, then lists of links). section 32.7 of system_architecture.md. Prices, hours and the
 * list of pages come from the panel, so it never says something the site does not.
 */

/** One line per page that is worth an assistant's time. Pages not listed here are left out. */
const PAGE_NOTES: Record<string, [title: string, note: string]> = {
  "/camping": ["Camping", "zona de camping, qué incluye y qué traer."],
  "/reservas": ["Reservas", "formulario para pedir una reserva de camping (fechas, personas y carpa)."],
  "/tarifas": ["Tarifas", "precios de escalada, camping, parqueadero y renta de equipos."],
  "/visita": ["Planea tu visita", "cómo llegar, horario, reglas del lugar y preguntas frecuentes."],
  "/escalada": ["Escalada", "la escalada en El Higuerón: muro y boulder."],
  "/muro": ["Muro Bendito Sea", "las rutas con su grado, altura y chapas."],
  "/boulder": ["Boulder", "bloques de boulder del lugar."],
  "/equipos": ["Equipos", "equipo de escalada que se alquila por día."],
  "/el-lugar": ["El lugar", "el bosque altoandino, la vereda y la historia del sitio."],
  "/galeria": ["Galería", "fotos del lugar."],
  "/comunidad": ["Comunidad", "publicaciones de los visitantes."],
  "/contacto": ["Contacto", "teléfono, WhatsApp, correo, dirección y datos legales."],
}

const LEGAL_NOTES: Record<string, [title: string, note: string]> = {
  "/terminos-y-condiciones": ["Términos y condiciones", "reglas de uso, reservas y responsabilidades."],
  "/politica-de-reembolsos": ["Cancelaciones y reembolsos", "plazos y condiciones."],
  "/politica-de-privacidad": ["Política de privacidad", "qué datos se guardan y para qué."],
  "/politica-de-cookies": ["Política de cookies", "cookies del sitio."],
}

const cop = (value: number) => `$${value.toLocaleString("es-CO")} COP`

export function buildLlmsTxt(input: {
  siteUrl: string
  prices: SitePrices
  openingHours: OpeningHours
  hidden: HiddenSections
  maintenanceMode: boolean
}): string {
  const { siteUrl, prices, openingHours, hidden, maintenanceMode } = input
  const visible = new Set(visiblePublicPages(hidden, maintenanceMode).map((page) => page.path))
  const link = (path: string, [title, note]: [string, string]) => `- [${title}](${siteUrl}/es${path}): ${note}`
  const pages = Object.entries(PAGE_NOTES).filter(([path]) => visible.has(path))
  const legal = Object.entries(LEGAL_NOTES).filter(([path]) => visible.has(path))

  const lines = [
    "# Camping El Higuerón",
    "",
    "> Parque natural de camping y escalada en el bosque altoandino de Choachí, Cundinamarca, " +
      "Colombia. Tiene el muro de escalada Bendito Sea (más de 15 rutas equipadas), zona de boulder " +
      "y zona de camping. El camping incluye la escalada durante la estadía.",
    "",
    "El sitio está en español; cada página tiene versión en inglés cambiando `/es/` por `/en/` en la dirección.",
    "",
    "## Datos clave",
    "",
    `- Dirección: ${LEGAL_INFO.address}. La dirección registrada es PR 6+100, ruta 4006A; en la zona se conoce como el km 23.`,
    `- Horario: lunes a viernes de ${openingHours.weekdays.open} a ${openingHours.weekdays.close}; sábados, domingos y festivos de ${openingHours.weekends.open} a ${openingHours.weekends.close}.`,
    `- Escalada: ${cop(prices.climbing)} por persona por día. No requiere reserva.`,
    `- Camping: ${cop(prices.camping)} por persona por noche, con la escalada incluida. Se reserva con al menos 24 horas de anticipación.`,
    `- Carpas de alquiler: de ${RENTAL_TENT.seasons} estaciones para ${RENTAL_TENT.people} personas, se cobran por noche y se piden en la reserva.`,
    `- Parqueadero: carro ${cop(prices.parkingCar)} y moto ${cop(prices.parkingMotorcycle)}, una sola vez por toda la estadía.`,
    "- Equipo de escalada: se alquila por día en el lugar.",
    `- Contacto: WhatsApp y teléfono ${LEGAL_INFO.phone}, correo ${LEGAL_INFO.email}.`,
    `- Prestador de servicios turísticos con RNT ${LEGAL_INFO.rnt}. ${LEGAL_INFO.razonSocial}, NIT ${LEGAL_INFO.nit}.`,
    "- Los precios y el horario de este archivo salen del sitio y cambian con él.",
  ]
  if (maintenanceMode) {
    lines.push("", "El sitio está en mantenimiento: por ahora solo están abiertas las páginas legales.")
  }
  if (pages.length) {
    lines.push("", "## Páginas", "", link("", ["Inicio", "presentación del lugar."]), ...pages.map(([path, note]) => link(path, note)))
  }
  if (legal.length) {
    lines.push("", "## Legal", "", ...legal.map(([path, note]) => link(path, note)))
  }
  lines.push("", "## Optional", "", `- [Mapa del sitio](${siteUrl}/sitemap.xml): todas las páginas públicas en los dos idiomas.`, "")
  return lines.join("\n")
}
