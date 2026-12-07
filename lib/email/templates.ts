/**
 * Pure email templates (no DB, no next-intl, no env): everything they need
 * arrives already resolved, so they can be rendered in a throwaway script to
 * preview the HTML. Label resolution lives in ./labels.ts, sending in
 * ./post-notifications.ts and ./reply-notifications.ts.
 */

import { formatCop, type ReservationTotals } from "@/lib/reservas/pricing"
import { RENTAL_TENT } from "@/lib/equipos/types"
import { comboPartLabel } from "@/lib/equipos/combos"
import type { ReservationComboLine } from "@/lib/reservas/types"
import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"

export type EmailLocale = "es" | "en"

/** Which message the email delivers. Categories of muro/camping/boulder posts
 *  map 1:1; equipos is a "review"; comunidad is a "plan". */
export type PostEmailKind = "incident" | "review" | "tip" | "question" | "plan"

export type UrgencyKey = "low" | "medium" | "high" | "critical"

export type RenderedEmail = { subject: string; html: string }

export type PostEmailData = {
  locale: EmailLocale
  siteUrl: string
  kind: PostEmailKind
  /** Translated section name, e.g. "Muro de escalada". */
  sectionLabel: string
  /** Public section path, e.g. "/muro". */
  sectionPath: string
  /** Moderation panel path the admin button points to. */
  adminPath: string
  authorName: string
  contactInfo: string
  comment: string
  urgencyLevel?: UrgencyKey | null
  /** Translated urgency, e.g. "Crítica". */
  urgencyLabel?: string | null
  rating?: number | null
  /** Translated route/problem chips. */
  tags?: string[]
  mediaUrls?: string[] | null
  socialMediaUrl?: string | null
  /** Extra label/value rows (used by the community plan). */
  details?: { label: string; value: string }[]
}

export type ReplyEmailData = {
  locale: EmailLocale
  siteUrl: string
  sectionLabel: string
  sectionPath: string
  adminPath: string
  /** Null when the original post no longer exists. */
  original: { authorName: string; excerpt: string; categoryLabel?: string | null } | null
  replierName: string
  replierContact: string
  reply: string
}

const COLORS = {
  forest: "#1f4d3a",
  orange: "#c35200",
  blue: "#2b6cb0",
  purple: "#6b46c1",
  urgency: { low: "#2f855a", medium: "#8a6100", high: "#c2410c", critical: "#c53030" } as Record<UrgencyKey, string>,
  incidentDefault: "#c53030",
}

const pick = <T>(locale: EmailLocale, es: T, en: T): T => (locale === "en" ? en : es)

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/** Only plain http(s) links are ever rendered as hrefs (blocks javascript:/data:). */
function safeUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed && /^https?:\/\//i.test(trimmed) ? trimmed : null
}

function stars(rating: number): string {
  const n = Math.max(0, Math.min(5, Math.round(rating)))
  return "★".repeat(n) + "☆".repeat(5 - n)
}

type Layout = {
  accent: string
  badge?: string
  title: string
  intro: string
  rows?: { label: string; value: string; html?: boolean }[]
  messageLabel?: string
  message?: string
  links?: { label: string; url: string }[]
  button?: { label: string; url: string }
  footer: string
  list?: { title: string; items: string[] }
}

function renderLayout(l: Layout): string {
  const rows = (l.rows ?? [])
    .map(
      (row) =>
        `<tr><td style="padding:6px 12px 6px 0;vertical-align:top;color:#6b7280;font-size:13px;white-space:nowrap">${escapeHtml(row.label)}</td><td style="padding:6px 0;color:#111827;font-size:14px">${row.html ? row.value : escapeHtml(row.value)}</td></tr>`,
    )
    .join("")

  const message = l.message
    ? `<div style="margin:16px 0 0">
<p style="margin:0 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280">${escapeHtml(l.messageLabel ?? "")}</p>
<div style="border-left:4px solid ${l.accent};background:#f9fafb;border-radius:4px;padding:12px 14px;font-size:14px;line-height:1.5;color:#111827;white-space:pre-wrap">${escapeHtml(l.message)}</div></div>`
    : ""

  const links = l.links?.length
    ? `<ul style="margin:16px 0 0;padding-left:18px;font-size:13px;line-height:1.7">${l.links
        .map((link) => `<li><a href="${escapeHtml(link.url)}" style="color:${l.accent}">${escapeHtml(link.label)}</a></li>`)
        .join("")}</ul>`
    : ""

  const button = l.button
    ? `<p style="margin:24px 0 0"><a href="${escapeHtml(l.button.url)}" style="display:inline-block;background:${l.accent};color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:10px 18px;border-radius:8px">${escapeHtml(l.button.label)}</a></p>`
    : ""

  const badge = l.badge
    ? `<span style="display:inline-block;background:rgba(0,0,0,.2);border-radius:999px;padding:3px 10px;font-size:12px;font-weight:bold;letter-spacing:.04em">${escapeHtml(l.badge)}</span>`
    : ""
  const list = l.list
    ? `<section style="margin-top:18px"><h2 style="font-size:15px;color:#1f4d3a">${escapeHtml(l.list.title)}</h2><ul style="font-size:13px;line-height:1.7;padding-left:20px">${l.list.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section>`
    : ""

  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f1e8;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
<div style="background:${l.accent};color:#ffffff;padding:20px 28px">${badge}<h1 style="margin:${badge ? "10px" : "0"} 0 0;font-size:20px;line-height:1.3">${escapeHtml(l.title)}</h1></div>
<div style="padding:24px 28px">
<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#374151">${escapeHtml(l.intro)}</p>
${rows ? `<table style="width:100%;border-collapse:collapse;border-top:1px solid #e5e7eb">${rows}</table>` : ""}
${message}${list}${links}${button}
<p style="margin:28px 0 0;font-size:12px;color:#9ca3af">${escapeHtml(l.footer)}</p>
</div></div></body></html>`
}

function footer(_locale: EmailLocale): string {
  return "El Higuerón · elhigueron.xyz"
}

function mediaLinks(data: Pick<PostEmailData, "locale" | "mediaUrls" | "socialMediaUrl">) {
  const links: { label: string; url: string }[] = []
  const social = safeUrl(data.socialMediaUrl)
  if (social) links.push({ label: pick(data.locale, "Enlace de redes sociales", "Social media link"), url: social })
  ;(data.mediaUrls ?? []).forEach((raw, i) => {
    const url = safeUrl(raw)
    if (url) links.push({ label: pick(data.locale, `Archivo adjunto ${i + 1}`, `Attachment ${i + 1}`), url })
  })
  return links
}

function accentFor(data: PostEmailData): string {
  switch (data.kind) {
    case "incident":
      return (data.urgencyLevel && COLORS.urgency[data.urgencyLevel]) || COLORS.incidentDefault
    case "review":
      return COLORS.forest
    case "tip":
      return COLORS.blue
    case "question":
      return COLORS.purple
    case "plan":
      return COLORS.orange
  }
}

/** Subjects are plain text: collapse any line breaks a visitor typed into a name. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim()

function adminSubject(d: PostEmailData): string {
  const l = d.locale
  const author = oneLine(d.authorName)
  switch (d.kind) {
    case "incident": {
      const level = d.urgencyLabel ? ` · ${d.urgencyLabel}` : ""
      const urgent = d.urgencyLevel === "high" || d.urgencyLevel === "critical"
      return pick(
        l,
        `[${urgent ? "URGENTE" : "ALERTA"}${level}] Incidente reportado en ${d.sectionLabel}`,
        `[${urgent ? "URGENT" : "ALERT"}${level}] Incident reported in ${d.sectionLabel}`,
      )
    }
    case "review":
      return pick(l, `Nueva reseña en ${d.sectionLabel} de ${author}`, `New review in ${d.sectionLabel} from ${author}`)
    case "tip":
      return pick(l, `Nuevo tip técnico en ${d.sectionLabel}`, `New technical tip in ${d.sectionLabel}`)
    case "question":
      return pick(l, `Nueva pregunta en ${d.sectionLabel} de ${author}`, `New question in ${d.sectionLabel} from ${author}`)
    case "plan":
      return pick(l, `Nuevo plan publicado en Comunidad por ${author}`, `New community plan posted by ${author}`)
  }
}

function adminCopy(d: PostEmailData) {
  const l = d.locale
  switch (d.kind) {
    case "incident":
      return {
        title: pick(l, "Alerta de seguridad reportada", "Safety alert reported"),
        intro: pick(
          l,
          `Un visitante reportó un incidente en ${d.sectionLabel}. Revísalo cuanto antes.`,
          `A visitor reported an incident in ${d.sectionLabel}. Please review it as soon as possible.`,
        ),
        badge: pick(l, "ALERTA", "ALERT"),
      }
    case "review":
      return {
        title: pick(l, "Nueva reseña recibida", "New review received"),
        intro: pick(l, `Un visitante compartió su experiencia en ${d.sectionLabel}.`, `A visitor shared their experience in ${d.sectionLabel}.`),
        badge: undefined,
      }
    case "tip":
      return {
        title: pick(l, "Nuevo tip técnico", "New technical tip"),
        intro: pick(l, `Un visitante compartió un consejo en ${d.sectionLabel}.`, `A visitor shared a tip in ${d.sectionLabel}.`),
        badge: undefined,
      }
    case "question":
      return {
        title: pick(l, "Nueva pregunta de un visitante", "New visitor question"),
        intro: pick(
          l,
          `Un visitante hizo una pregunta en ${d.sectionLabel}. Puedes responderle escribiéndole directamente.`,
          `A visitor asked a question in ${d.sectionLabel}. You can answer by writing to them directly.`,
        ),
        badge: undefined,
      }
    case "plan":
      return {
        title: pick(l, "Nuevo plan en Comunidad", "New community plan"),
        intro: pick(l, "Un visitante publicó un plan para coordinar con otros.", "A visitor posted a plan to coordinate with others."),
        badge: undefined,
      }
  }
}

function visitorCopy(d: PostEmailData) {
  const l = d.locale
  const name = d.authorName
  switch (d.kind) {
    case "incident":
      return {
        subject: pick(l, "Recibimos tu reporte de seguridad", "We received your safety report"),
        title: pick(l, `Gracias por avisarnos, ${name}`, `Thanks for letting us know, ${name}`),
        intro: pick(
          l,
          "La seguridad es nuestra prioridad. El equipo de El Higuerón revisará tu reporte lo antes posible. Mientras tanto, extrema la precaución en la zona señalada. Esta es una copia de lo que enviaste:",
          "Safety is our priority. The El Higuerón team will review your report as soon as possible. In the meantime, please take extra care around the area you mentioned. Here is a copy of what you sent:",
        ),
        messageLabel: pick(l, "Tu reporte", "Your report"),
      }
    case "review":
      return {
        subject: pick(l, "Gracias por tu reseña en El Higuerón", "Thanks for your review at El Higuerón"),
        title: pick(l, `¡Gracias por compartir tu experiencia, ${name}!`, `Thanks for sharing your experience, ${name}!`),
        intro: pick(
          l,
          `Tu reseña en ${d.sectionLabel} ya fue recibida y ayuda a otros visitantes y a nosotros a mejorar. Esta es una copia:`,
          `Your review in ${d.sectionLabel} was received and helps other visitors and us improve. Here is a copy:`,
        ),
        messageLabel: pick(l, "Tu reseña", "Your review"),
      }
    case "tip":
      return {
        subject: pick(l, "Gracias por tu consejo en El Higuerón", "Thanks for your tip at El Higuerón"),
        title: pick(l, `¡Gran aporte, ${name}!`, `Great contribution, ${name}!`),
        intro: pick(
          l,
          `Tu consejo técnico en ${d.sectionLabel} puede ayudar a otros escaladores. Esta es una copia de lo que compartiste:`,
          `Your technical tip in ${d.sectionLabel} can help other climbers. Here is a copy of what you shared:`,
        ),
        messageLabel: pick(l, "Tu consejo", "Your tip"),
      }
    case "question":
      return {
        subject: pick(l, "Recibimos tu pregunta en El Higuerón", "We received your question at El Higuerón"),
        title: pick(l, `Recibimos tu pregunta, ${name}`, `We got your question, ${name}`),
        intro: pick(
          l,
          "La comunidad y el equipo de El Higuerón podrán responderte. Te avisaremos a este correo cuando alguien responda tu publicación. Esta es una copia:",
          "The community and the El Higuerón team can answer you. We will email you at this address when someone replies to your post. Here is a copy:",
        ),
        messageLabel: pick(l, "Tu pregunta", "Your question"),
      }
    case "plan":
      return {
        subject: pick(l, "Tu plan fue publicado en El Higuerón", "Your plan was posted at El Higuerón"),
        title: pick(l, `¡Tu plan ya está publicado, ${name}!`, `Your plan is live, ${name}!`),
        intro: pick(
          l,
          "Otros visitantes ya pueden verlo y contactarte para coordinar. Avisaremos a este correo si alguien responde. Esto es lo que publicaste:",
          "Other visitors can now see it and contact you to coordinate. We will email you if someone replies. Here is what you posted:",
        ),
        messageLabel: pick(l, "Notas", "Notes"),
      }
  }
}

function tagsRow(d: PostEmailData, label: string) {
  if (!d.tags?.length) return []
  return [{ label, value: d.tags.join(" · ") }]
}

function ratingRow(d: PostEmailData) {
  if (d.rating == null || d.rating < 1) return []
  return [
    {
      label: pick(d.locale, "Calificación", "Rating"),
      value: `<span style="color:${COLORS.orange};font-size:16px;letter-spacing:2px">${stars(d.rating)}</span> <span style="color:#6b7280">${d.rating}/5</span>`,
      html: true,
    },
  ]
}

export function buildPostEmails(d: PostEmailData): { admin: RenderedEmail; visitor: RenderedEmail } {
  const l = d.locale
  const accent = accentFor(d)
  const links = mediaLinks(d)
  const tagLabel = pick(l, "Ruta / zona", "Route / area")
  const urgencyRow =
    d.kind === "incident" && d.urgencyLabel
      ? [{ label: pick(l, "Urgencia", "Urgency"), value: d.urgencyLabel }]
      : []

  const admin = adminCopy(d)
  const adminHtml = renderLayout({
    accent,
    badge: admin.badge,
    title: admin.title,
    intro: admin.intro,
    rows: [
      { label: pick(l, "Autor", "Author"), value: d.authorName },
      { label: pick(l, "Contacto", "Contact"), value: d.contactInfo },
      ...urgencyRow,
      ...ratingRow(d),
      ...tagsRow(d, tagLabel),
      ...(d.details ?? []),
    ],
    messageLabel: d.kind === "plan" ? pick(l, "Notas", "Notes") : pick(l, "Mensaje", "Message"),
    message: d.comment,
    links,
    button: { label: pick(l, "Abrir panel de moderación", "Open moderation panel"), url: `${d.siteUrl}/${l}${d.adminPath}` },
    footer: footer(l),
  })

  const v = visitorCopy(d)
  const visitorHtml = renderLayout({
    accent,
    title: v.title,
    intro: v.intro,
    rows: [...urgencyRow, ...ratingRow(d), ...tagsRow(d, tagLabel), ...(d.details ?? [])],
    messageLabel: v.messageLabel,
    message: d.comment,
    links,
    button: { label: pick(l, `Ver ${d.sectionLabel}`, `View ${d.sectionLabel}`), url: `${d.siteUrl}/${l}${d.sectionPath}` },
    footer: footer(l),
  })

  return {
    admin: { subject: adminSubject(d), html: adminHtml },
    visitor: { subject: v.subject, html: visitorHtml },
  }
}

export type ReservationEmailData = {
  locale: EmailLocale
  siteUrl: string
  name: string
  /** Normalized email, null when the visitor only left a phone. */
  email: string | null
  /** Normalized E.164 phone, null when not provided. */
  phone: string | null
  people: number
  arrivalDate: string
  departureDate: string
  nights: number
  tents: number
  /** Entry rate captured when the reservation was submitted. */
  entryPricePerPersonNight: number
  /** null with tents > 0 = price not defined yet ("to be confirmed"). */
  tentPricePerNight: number | null
  /** Combos asked for, as copied when the request was sent (section 6.b.3). */
  combos?: ReservationComboLine[]
  notes: string | null
  totals: ReservationTotals
  occupancy?: { date: string; booked: number; capacity: number | null; remaining: number | null }[]
}

function isoToDmy(iso: string): string {
  const [y, m, d] = iso.split("-")
  return y && m && d ? `${d}/${m}/${y}` : iso
}

function reservationRows(d: ReservationEmailData) {
  const l = d.locale
  const tbc = pick(l, "Por confirmar", "To be confirmed")
  const rows: { label: string; value: string; html?: boolean }[] = [
    { label: pick(l, "Fecha de ingreso", "Arrival date"), value: isoToDmy(d.arrivalDate) },
    { label: pick(l, "Fecha de salida", "Departure date"), value: isoToDmy(d.departureDate) },
    { label: pick(l, "Días de estadía", "Nights"), value: String(d.nights) },
    { label: pick(l, "Personas", "People"), value: String(d.people) },
    {
      label: pick(l, "Ingreso camping", "Camping entry"),
      value: `${d.people} × ${d.nights} × ${formatCop(d.entryPricePerPersonNight, l)} = ${formatCop(d.totals.entryTotal, l)}`,
    },
  ]
  if (d.tents > 0) {
    rows.push({
      label: pick(
        l,
        `Renta de carpas (${RENTAL_TENT.seasons} estaciones, para ${RENTAL_TENT.people} personas cada una)`,
        `Tent rental (${RENTAL_TENT.seasons}-season, sleeps ${RENTAL_TENT.people} each)`,
      ),
      value:
        d.tentPricePerNight != null && d.totals.tentTotal != null
          ? `${d.tents} × ${d.nights} × ${formatCop(d.tentPricePerNight, l)} = ${formatCop(d.totals.tentTotal, l)}`
          : `${d.tents} (${tbc})`,
    })
  }
  const categories = (l === "en" ? enMessages : esMessages).Panel.equipment.categories as Record<string, string>
  for (const combo of d.combos ?? []) {
    const contents = combo.parts
      .map((part) => `${part.quantity} × ${comboPartLabel(categories[part.category] ?? categories.otros, part.category, part.name)}`)
      .join(" + ")
    rows.push({
      label: `${pick(l, "Combo", "Combo")} ${combo.name} (${contents})`,
      value: `${combo.quantity} × ${d.nights} × ${formatCop(combo.pricePerNight, l)} = ${formatCop(combo.quantity * d.nights * combo.pricePerNight, l)}`,
    })
  }
  rows.push({
    label: pick(l, "Total estimado", "Estimated total"),
    value: `<strong>${escapeHtml(formatCop(d.totals.total, l))}</strong>${
      d.totals.tentPriceKnown ? "" : escapeHtml(` + ${pick(l, "renta de carpas por confirmar", "tent rental to be confirmed")}`)
    }`,
    html: true,
  })
  return rows
}

export function buildReservationEmails(d: ReservationEmailData): { admin: RenderedEmail; customer: RenderedEmail | null } {
  const l = d.locale
  const summaryRows = reservationRows(d)
  const siteFooter = footer(l)
  const noteLabel = pick(l, "Notas del cliente", "Customer notes")

  const contactRows: { label: string; value: string; html?: boolean }[] = []
  if (d.email) contactRows.push({ label: pick(l, "Correo", "Email"), value: d.email })
  if (d.phone) contactRows.push({ label: pick(l, "Teléfono", "Phone"), value: d.phone })

  const onlyPhoneWarning =
    !d.email && d.phone
      ? [
          {
            label: pick(l, "⚠ Atención", "⚠ Notice"),
            value: `<span style="color:${COLORS.incidentDefault};font-weight:bold">${escapeHtml(
              pick(
                l,
                "El cliente NO dejó correo: no recibió confirmación por email. Contáctalo por teléfono / WhatsApp.",
                "The customer did NOT leave an email: they received no email confirmation. Contact them by phone / WhatsApp.",
              ),
            )}</span> <a href="https://wa.me/${escapeHtml(d.phone.replace(/\D/g, ""))}" style="color:${COLORS.forest}">WhatsApp</a>`,
            html: true,
          },
        ]
      : []
  const occupancyRows = (d.occupancy ?? []).map((night) => ({
    label: pick(l, "Ocupación noche", "Night occupancy") + ` ${isoToDmy(night.date)}`,
    value: night.capacity === null
      ? `${night.booked} ${pick(l, "ocupadas · aforo sin configurar", "occupied · capacity not configured")}`
      : `${night.booked}/${night.capacity} · ${night.remaining} ${pick(l, "libres", "remaining")}`,
  }))

  const admin = renderLayout({
    accent: COLORS.forest,
    badge: !d.email ? pick(l, "SOLO TELÉFONO", "PHONE ONLY") : undefined,
    title: pick(l, "Nueva reserva de camping", "New camping reservation"),
    intro: pick(
      l,
      `${d.name} solicitó una reserva de camping. Revísala y confírmala por su medio de contacto.`,
      `${d.name} requested a camping reservation. Review it and confirm through their contact method.`,
    ),
    rows: [{ label: pick(l, "Nombre", "Name"), value: d.name }, ...onlyPhoneWarning, ...contactRows, ...summaryRows, ...occupancyRows],
    messageLabel: noteLabel,
    message: d.notes ?? undefined,
    button: { label: pick(l, "Abrir panel de reservas", "Open reservations panel"), url: `${d.siteUrl}/${l}/admin/reservas` },
    footer: siteFooter,
  })

  const customer = d.email
    ? renderLayout({
        accent: COLORS.forest,
        title: pick(l, `¡Recibimos tu solicitud, ${d.name}!`, `We received your request, ${d.name}!`),
        intro: pick(
          l,
          "Recibimos tu pre-reserva de camping; aún requiere confirmación del equipo. El valor es un estimado del ingreso y la renta de carpas; no incluye otros servicios.",
          "We received your camping request; our team still needs to confirm it. The amount is an estimate of the entry fee and tent rental; it excludes other services.",
        ),
        rows: summaryRows,
        list: {
          title: pick(l, "Reglas del bosque altoandino", "High Andean forest rules"),
          items: Object.values((l === "en" ? enMessages : esMessages).Visita.rules)
            .filter((rule): rule is { title: string; description: string } => typeof rule === "object" && rule !== null && "description" in rule)
            .map((rule) => `${rule.title}: ${rule.description}`),
        },
        links: [
          { label: pick(l, "Términos y condiciones", "Terms and conditions"), url: `${d.siteUrl}/${l}/terminos-y-condiciones` },
          { label: pick(l, "Política de privacidad", "Privacy policy"), url: `${d.siteUrl}/${l}/politica-de-privacidad` },
          { label: pick(l, "Cancelaciones y reembolsos", "Cancellations and refunds"), url: `${d.siteUrl}/${l}/politica-de-reembolsos` },
        ],
        messageLabel: pick(l, "Tus notas", "Your notes"),
        message: d.notes ?? undefined,
        button: { label: pick(l, "Ver Camping", "View Camping"), url: `${d.siteUrl}/${l}/camping` },
        footer: siteFooter,
      })
    : null

  return {
    admin: {
      subject: pick(
        l,
        `Nueva reserva de camping de ${oneLine(d.name)}${d.email ? "" : " (solo teléfono)"} · ${isoToDmy(d.arrivalDate)}`,
        `New camping reservation from ${oneLine(d.name)}${d.email ? "" : " (phone only)"} · ${isoToDmy(d.arrivalDate)}`,
      ),
      html: admin,
    },
    customer: customer
      ? {
          subject: pick(l, "Resumen de tu reserva de camping en El Higuerón", "Your camping reservation summary at El Higuerón"),
          html: customer,
        }
      : null,
  }
}

export function buildReservationStatusEmail(
  d: ReservationEmailData & { status: "confirmed" | "cancelled" | "expired" },
): RenderedEmail {
  const l = d.locale
  const confirmed = d.status === "confirmed"
  const expired = d.status === "expired"
  return {
    subject: confirmed
      ? pick(l, "Tu reserva de camping fue confirmada", "Your camping booking is confirmed")
      : expired
        ? pick(l, "Tu solicitud de camping venció", "Your camping request expired")
        : pick(l, "Tu solicitud de camping fue cancelada", "Your camping request was cancelled"),
    html: renderLayout({
      accent: confirmed ? COLORS.forest : COLORS.orange,
      title: confirmed ? pick(l, "Reserva confirmada", "Booking confirmed")
        : expired ? pick(l, "Solicitud vencida", "Request expired")
          : pick(l, "Reserva cancelada", "Booking cancelled"),
      intro: confirmed
        ? pick(l, "El equipo confirmó tu estancia. Conserva este correo y contáctanos si tienes dudas.", "Our team confirmed your stay. Keep this email and contact us if you have questions.")
        : expired
          ? pick(l, "Tu solicitud no se confirmó a tiempo y el cupo quedó libre. Si todavía quieres venir, haz una nueva solicitud o escríbenos.", "Your request was not confirmed in time and its places were released. If you still want to come, send a new request or write to us.")
          : pick(l, "Tu solicitud fue cancelada y el cupo quedó liberado. Contáctanos si necesitas aclaraciones.", "Your request was cancelled and its places released. Contact us if you have questions."),
      rows: reservationRows(d),
      links: [{ label: pick(l, "Términos y condiciones", "Terms and conditions"), url: `${d.siteUrl}/${l}/terminos-y-condiciones` }],
      footer: footer(l),
    }),
  }
}

/** Tells the team that places were released without them doing anything. */
export function buildReservationReleasedAdminEmail(
  d: ReservationEmailData & { kind: "cancelled_admin" | "expired_admin" },
): RenderedEmail {
  const l = d.locale
  const expired = d.kind === "expired_admin"
  const contactRows: { label: string; value: string }[] = []
  if (d.email) contactRows.push({ label: pick(l, "Correo", "Email"), value: d.email })
  if (d.phone) contactRows.push({ label: pick(l, "Teléfono", "Phone"), value: d.phone })
  const title = expired
    ? pick(l, "Venció una solicitud de camping", "A camping request expired")
    : pick(l, "Un cliente canceló su reserva", "A customer cancelled their booking")
  return {
    subject: `${title} · ${oneLine(d.name)} · ${isoToDmy(d.arrivalDate)}`,
    html: renderLayout({
      accent: COLORS.orange,
      title,
      intro: expired
        ? pick(l, "Nadie la confirmó a tiempo y el cupo quedó libre. Si fue un descuido, contacta al cliente.", "Nobody confirmed it in time and its places were released. If this was a mistake, contact the customer.")
        : pick(l, "La canceló desde su cuenta y el cupo quedó libre. No tienes que hacer nada.", "They cancelled it from their account and its places were released. You do not need to do anything."),
      rows: [{ label: pick(l, "Nombre", "Name"), value: d.name }, ...contactRows, ...reservationRows(d)],
      button: { label: pick(l, "Abrir panel de reservas", "Open reservations panel"), url: `${d.siteUrl}/${l}/admin/reservas` },
      footer: footer(l),
    }),
  }
}

export function buildReplyEmails(d: ReplyEmailData): {
  admin: RenderedEmail
  postAuthor: RenderedEmail
  replier: RenderedEmail
} {
  const l = d.locale
  const sectionUrl = `${d.siteUrl}/${l}${d.sectionPath}`
  const original = d.original
  const originalRows = original
    ? [
        {
          label: pick(l, "Publicación de", "Post by"),
          value: original.categoryLabel ? `${original.authorName} (${original.categoryLabel})` : original.authorName,
        },
        { label: pick(l, "Texto original", "Original text"), value: original.excerpt },
      ]
    : []

  const admin = renderLayout({
    accent: COLORS.forest,
    title: pick(l, "Nueva respuesta recibida", "New reply received"),
    intro: pick(l, `Un visitante respondió a una publicación en ${d.sectionLabel}.`, `A visitor replied to a post in ${d.sectionLabel}.`),
    rows: [
      { label: pick(l, "Responde", "Replier"), value: d.replierName },
      { label: pick(l, "Contacto", "Contact"), value: d.replierContact },
      ...originalRows,
    ],
    messageLabel: pick(l, "Respuesta", "Reply"),
    message: d.reply,
    button: { label: pick(l, "Abrir panel de moderación", "Open moderation panel"), url: `${d.siteUrl}/${l}${d.adminPath}` },
    footer: footer(l),
  })

  const postAuthor = renderLayout({
    accent: COLORS.forest,
    title: pick(l, `${d.replierName} respondió a tu publicación`, `${d.replierName} replied to your post`),
    intro: pick(
      l,
      `Alguien de la comunidad respondió tu publicación en ${d.sectionLabel}:`,
      `Someone from the community replied to your post in ${d.sectionLabel}:`,
    ),
    rows: original ? [{ label: pick(l, "Tu publicación", "Your post"), value: original.excerpt }] : [],
    messageLabel: pick(l, `Respuesta de ${d.replierName}`, `Reply from ${d.replierName}`),
    message: d.reply,
    button: { label: pick(l, "Ver la conversación", "View the conversation"), url: sectionUrl },
    footer: footer(l),
  })

  const replier = renderLayout({
    accent: COLORS.forest,
    title: pick(l, `¡Gracias por responder, ${d.replierName}!`, `Thanks for replying, ${d.replierName}!`),
    intro: pick(
      l,
      `Recibimos tu respuesta en ${d.sectionLabel}. Esta es una copia de lo que enviaste:`,
      `We received your reply in ${d.sectionLabel}. Here is a copy of what you sent:`,
    ),
    rows: original ? [{ label: pick(l, "Publicación original", "Original post"), value: original.excerpt }] : [],
    messageLabel: pick(l, "Tu respuesta", "Your reply"),
    message: d.reply,
    button: { label: pick(l, "Ver la conversación", "View the conversation"), url: sectionUrl },
    footer: footer(l),
  })

  return {
    admin: {
      subject: pick(l, `Nueva respuesta en ${d.sectionLabel} de ${oneLine(d.replierName)}`, `New reply in ${d.sectionLabel} from ${oneLine(d.replierName)}`),
      html: admin,
    },
    postAuthor: {
      subject: pick(l, `${oneLine(d.replierName)} respondió a tu publicación en El Higuerón`, `${oneLine(d.replierName)} replied to your post at El Higuerón`),
      html: postAuthor,
    },
    replier: {
      subject: pick(l, "Recibimos tu respuesta en El Higuerón", "We received your reply at El Higuerón"),
      html: replier,
    },
  }
}
