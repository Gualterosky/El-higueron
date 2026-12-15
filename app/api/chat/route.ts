import { after, NextResponse } from "next/server"
import OpenAI from "openai"
import fs from "fs"
import path from "path"
import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import { db } from "@/lib/db"
import { chatMessage, chatSession } from "@/lib/db/schema"
import { getSiteSettings } from "@/lib/site-settings"
import { getSiteUrl } from "@/lib/email/resend"
import { LEGAL_DOCS_UPDATED, LEGAL_INFO } from "@/lib/legal-info"
import { formatCop } from "@/lib/reservas/pricing"
import { consentInsert } from "@/lib/privacy/consent"
import { resolveChatSession } from "@/lib/chat/session"
import { isOverTotalLimit, isRateLimited } from "@/lib/rate-limit/guard"
import { isSameOrigin, readTextUpTo } from "@/lib/http/request"
import {
  buildChatClimbingFacts,
  buildCardsCatalogPrompt,
  MAX_CHAT_CARDS,
  resolveChatCards,
} from "@/lib/chat/interactive-content"
import { MAX_BODY_BYTES, validateChatRequest } from "@/lib/chat/request"
import type { ChatCard } from "@/lib/chat/types"
import { formatTime, type HiddenSections, type OpeningHours, type SitePrices } from "@/lib/site-settings/types"

const chatErrors = {
  es: esMessages.Chat.api,
  en: enMessages.Chat.api,
} as const

// Knowledge base files rarely change at runtime; read them once per server
// instance instead of hitting the filesystem on every chat request.
const knowledgeCache = new Map<string, string>()

function loadKnowledge(locale: string): string {
  const cached = knowledgeCache.get(locale)
  if (cached !== undefined) return cached

  const isEn = locale === "en"
  const preferredPath = path.join(
    process.cwd(),
    "public",
    isEn ? "Memoria_Camping_El_Higueron.en.md" : "Memoria_Camping_El_Higueron.md"
  )
  const fallbackPath = path.join(process.cwd(), "public", "Memoria_Camping_El_Higueron.md")

  let knowledge = ""
  try {
    const filePath = fs.existsSync(preferredPath) ? preferredPath : fallbackPath
    if (fs.existsSync(filePath)) {
      knowledge = fs.readFileSync(filePath, "utf-8")
    }
  } catch (error) {
    console.error("Error reading memory file:", error)
  }

  knowledgeCache.set(locale, knowledge)
  return knowledge
}

function getSystemInstructions(locale: string, prices: SitePrices, hours: OpeningHours): string {
  const isEn = locale === "en"
  const knowledge = loadKnowledge(locale)
  const site = getSiteUrl()
  const legalDate = new Intl.DateTimeFormat(isEn ? "en-US" : "es-CO", { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(LEGAL_DOCS_UPDATED))
  const range = (day: keyof OpeningHours) => `${formatTime(hours[day].open, locale)}–${formatTime(hours[day].close, locale)}`
  const hoursRule = isEn
    ? `Park opening hours (set in the admin panel, current source of truth): Monday to Friday ${range("weekdays")}; Saturdays, Sundays and public holidays ${range("weekends")}. Camping is charged per person per night, whatever the arrival or departure time.`
    : `Horario del parque (lo edita el panel, es la fuente de verdad actual): lunes a viernes ${range("weekdays")}; sábados, domingos y festivos ${range("weekends")}. El camping se cobra por persona y por noche, sin importar la hora de llegada o salida.`
  const rateRule = isEn
    ? `Current entry fees (COP): climbing ${formatCop(prices.climbing, "en")} per person per day (wall and boulder); camping ${formatCop(prices.camping, "en")} per person per night, and it includes climbing during the stay (someone who climbs during the day and camps at night pays only camping); parking ${formatCop(prices.parkingCar, "en")} per car and ${formatCop(prices.parkingMotorcycle, "en")} per motorcycle, once for the whole stay. Payment is made on arrival, in cash or by Bre-B transfer; the website takes no payments. These fees are the current source of truth; do not quote older rates from the knowledge base.`
    : `Tarifas vigentes de ingreso (COP): escalada ${formatCop(prices.climbing)} por persona por día (muro y boulder); camping ${formatCop(prices.camping)} por persona por noche, e incluye la escalada durante la estadía (quien escala de día y acampa en la noche paga solo el camping); parqueadero ${formatCop(prices.parkingCar)} por carro y ${formatCop(prices.parkingMotorcycle)} por moto, una sola vez por toda la estadía. Se paga al llegar, en efectivo o por transferencia con Bre-B; el sitio web no recibe pagos. Estas tarifas son la fuente de verdad actual; no cites tarifas antiguas de la memoria.`

  const languageRule = isEn
    ? `Always respond in English, warmly and clearly. If the knowledge base is in Spanish, translate facts into natural English. Keep proper nouns (El Higuerón, Bendito Sea, Choachí) unchanged.`
    : `Responde siempre en español y de manera amable.`

  const contentRules = isEn
    ? `Important clarifications:
- /reservas is ONLY for booking camping; climbing and gear rental do not require a reservation (they are handled on site).
- Rental prices and gear availability in the knowledge base may be outdated: point users to the equipment page for current figures and do not promise exact rental prices or stock.
- Do not present upcoming events as confirmed if they have no defined date.
- Hikes: El Higuerón does not offer hikes or guided walks. The park is large, so visitors can walk around it on their own. For a hike near the area, recommend Ventana de la Luna, a nearby company that runs hiking and ecotourism outings to waterfalls, lagoons and ancestral trails, always with a guide who talks about the stories, culture, environment and everything found along the way. Share their website so the user can find more information there: https://www.ventanadelaluna.com/ . Suggest they can stay and camp at El Higuerón and go on the hike the next day.
- Bookings, account and legal documents: summarize in plain words and link the page for details (privacy ${site}/en/politica-de-privacidad, terms ${site}/en/terminos-y-condiciones, cookies ${site}/en/politica-de-cookies, cancellations and refunds ${site}/en/politica-de-reembolsos; last change on ${legalDate}, each page shows its own date). Key facts: a camping booking is a request, not a payment or a confirmation; the team confirms it. Someone whose booking is linked to their account through a confirmed email can cancel it in My account → My bookings until the day before arrival; anyone else writes on WhatsApp, ideally 24 hours ahead. A phone is verified by sending the code shown on the site via WhatsApp from that same number, and a team member checks it and replies. Do not give legal advice on specific refund or withdrawal cases: point to the refunds policy and the contact channels.`
    : `Aclaraciones importantes:
- /reservas es SOLO para reservar camping; la escalada y la renta de equipos no requieren reserva (se gestionan en el sitio).
- Los precios de renta y la disponibilidad de equipos del documento pueden estar desactualizados: remite a la página de equipos para las cifras vigentes y no prometas stock ni precios exactos de renta.
- No presentes eventos próximos como confirmados si no tienen fecha definida.
- Caminatas: El Higuerón no ofrece caminatas ni caminatas guiadas. El parque es grande, así que se pueden hacer recorridos por cuenta propia dentro del lugar. Para una caminata cerca del sector, recomienda Ventana de la Luna, una empresa cercana que realiza actividades de senderismo y ecoturismo: visitan cascadas, lagunas y senderos ancestrales, acompañados de un guía que da una charla sobre historias, cultura, medio ambiente y todo lo que se encuentra en el camino. Comparte su sitio web para que el usuario consulte más información allí: https://www.ventanadelaluna.com/ . Sugiere que puede hospedarse y acampar en El Higuerón y al día siguiente ir a la caminata.
- Reservas, cuenta y documentos legales: resume con palabras sencillas y enlaza la página para el detalle (privacidad ${site}/es/politica-de-privacidad, términos ${site}/es/terminos-y-condiciones, cookies ${site}/es/politica-de-cookies, cancelaciones y reembolsos ${site}/es/politica-de-reembolsos; último cambio el ${legalDate}, cada página muestra su fecha). Datos clave: una reserva de camping es una solicitud, no un pago ni una confirmación; el equipo la confirma. Quien tiene la reserva vinculada a su cuenta con un correo confirmado la cancela en Mi cuenta → Mis reservas hasta el día antes de llegar; los demás escriben por WhatsApp, si pueden con 24 horas de antelación. El teléfono se verifica enviando por WhatsApp, desde ese mismo número, el código que muestra el sitio, y una persona del equipo lo revisa y responde. No des asesoría legal sobre casos concretos de reembolso o retracto: remite a la política de reembolsos y a los canales de contacto.`

  const climbingFacts = buildChatClimbingFacts(isEn ? "en" : "es")
  const factsRule = isEn
    ? "These route and boulder details come from the current site pages. They override conflicting lengths, grades or bolt counts in the older knowledge base. 'Not recorded' means do not guess."
    : "Estos datos de rutas y boulders vienen de las fichas actuales del sitio y prevalecen sobre longitudes, grados o chapas contradictorias en la memoria antigua. 'Por definir' significa que no debes adivinar."

  if (!knowledge) {
    return `
Eres "Mr. Gaque", el sabio y cálido asesor virtual de "Camping El Higuerón" en Choachí, Cundinamarca.
${languageRule}
${rateRule}
${hoursRule}
${contentRules}
${factsRule}
${climbingFacts}
Si no tienes información específica o no está en la base de conocimientos, responde:
"Lo siento, no tengo esa información registrada en este momento. Por favor, comunícate directamente a nuestras líneas de atención autorizadas para brindarte soporte detallado."
e invita al usuario a contactar por WhatsApp: ${LEGAL_INFO.phone}.
`
  }

  return `${languageRule}\n${rateRule}\n${hoursRule}\n${contentRules}\n\n${knowledge}\n\n${factsRule}\n${climbingFacts}`
}

// Reuse a single OpenAI client across requests instead of constructing one each time.
let openaiClient: OpenAI | null = null

const CHAT_MODEL = "gpt-6-luna"

function getOpenAiClient(): OpenAI | null {
  if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY.trim() === "") {
    return null
  }
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  }
  return openaiClient
}

/**
 * Picks up to MAX_CHAT_CARDS interactive cards for the reply via a small,
 * isolated structured-output call that runs in parallel with the main
 * completion. Any failure (unsupported response_format, invalid JSON,
 * provider error) degrades to "no cards" — it must never break the chat.
 * The model only returns ids; URLs/images are resolved from the curated
 * catalog, never from the model.
 */
async function selectChatCards(opts: {
  openai: OpenAI
  locale: "es" | "en"
  hiddenSections?: HiddenSections
  userMessage: string
  history: { role: string; content: string }[]
}): Promise<ChatCard[]> {
  try {
    const { openai, locale, hiddenSections, userMessage, history } = opts
    const isEn = locale === "en"
    const system = isEn
      ? `You are a visual card picker for the Camping El Higuerón website chatbot. Given the conversation, choose up to ${MAX_CHAT_CARDS} cards whose button leads to the matching page.
Rules:
- Only ids from the list below; a specific card (route-*, boulder-*, equipo-*) takes priority over its generic section card.
- Return [] when nothing clearly matches; never invent ids and do not pick topics mentioned only in passing.
- Cards listed here are the only public pages available; hidden sections are already omitted.

Cards (id — what it links to):
${buildCardsCatalogPrompt("en", hiddenSections)}`
      : `Eres un selector de tarjetas visuales para el chatbot del sitio de Camping El Higuerón. Dada la conversación, elige hasta ${MAX_CHAT_CARDS} tarjetas cuyo botón lleve a la página correspondiente.
Reglas:
- Solo ids de la lista de abajo; una ficha concreta (route-*, boulder-*, equipo-*) tiene prioridad sobre su sección genérica.
- Devuelve [] cuando nada encaje claramente; nunca inventes ids ni elijas temas que solo se mencionaron de pasada.
- Las tarjetas listadas son las únicas páginas públicas disponibles; las secciones ocultas ya están omitidas.

Tarjetas (id — qué enlaza):
${buildCardsCatalogPrompt("es", hiddenSections)}`

    const completion = await openai.chat.completions.create(
      {
        model: CHAT_MODEL,
        reasoning_effort: "none",
        messages: [
          { role: "system", content: system },
          ...history.slice(-6),
          { role: "user", content: userMessage },
        ] as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "chat_cards",
            strict: true,
            schema: {
              type: "object",
              properties: {
                cardIds: {
                  type: "array",
                  items: { type: "string" },
                  maxItems: MAX_CHAT_CARDS,
                  description: "IDs del catálogo de tarjetas (0-2); [] si ninguna encaja.",
                },
              },
              required: ["cardIds"],
              additionalProperties: false,
            },
          },
        },
      },
      { timeout: 5000, maxRetries: 0 },
    )

    const raw = completion.choices[0]?.message?.content || "{}"
    const parsed = JSON.parse(raw) as { cardIds?: unknown }
    return resolveChatCards(parsed.cardIds, locale, hiddenSections)
  } catch (error) {
    console.warn("Chat card selection failed:", error)
    return []
  }
}

/** Persist the session and message pair — errors are swallowed so they never break the chat. */
async function logChatMessage(opts: {
  sessionId: string
  locale: string
  userAgent: string | null
  userMessage: string
  botResponse: string
}) {
  try {
    const { sessionId, locale, userAgent, userMessage, botResponse } = opts

    const now = new Date()

    await db
      .insert(chatSession)
      .values({
        id: sessionId,
        locale,
        userAgent,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: chatSession.id,
        set: { updatedAt: now, locale },
      })

    await db.insert(chatMessage).values({
      id: crypto.randomUUID(),
      sessionId,
      userMessage,
      botResponse,
      createdAt: now,
    })
  } catch (err) {
    console.error("Chat logging error:", err)
  }
}

export async function POST(req: Request) {
  let locale: "es" | "en" = "es"

  try {
    // Only pages of this site: every message costs money.
    if (!isSameOrigin(req)) {
      return NextResponse.json({ error: chatErrors.es.invalidRequest }, { status: 403 })
    }
    const raw = await readTextUpTo(req, MAX_BODY_BYTES)
    if (raw === null) {
      return NextResponse.json({ error: chatErrors.es.invalidRequest }, { status: 413 })
    }

    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return NextResponse.json({ error: chatErrors.es.invalidRequest }, { status: 400 })
    }

    const validated = validateChatRequest(body)
    locale = validated.locale
    const errors = chatErrors[locale]
    if (!validated.ok) {
      return NextResponse.json({ error: errors[validated.error] }, { status: validated.status })
    }

    const { message, history, sessionToken } = validated
    const openai = getOpenAiClient()
    if (!openai) {
      console.error("[chat] OPENAI_API_KEY is not configured on the server")
      return NextResponse.json({ error: errors.unavailable }, { status: 503 })
    }

    if (await isRateLimited("chat")) {
      return NextResponse.json({ error: errors.rateLimited }, { status: 429 })
    }
    if (await isOverTotalLimit("chat")) {
      return NextResponse.json({ error: errors.dailyLimit }, { status: 429 })
    }

    // Record the visitor's decision before sending their message to OpenAI: once per
    // conversation and notice version (the table has a unique index).
    const session = resolveChatSession(sessionToken)
    await consentInsert("chat", session.id)
    const { prices, hiddenSections, openingHours } = await getSiteSettings()
    const systemPrompt = getSystemInstructions(locale, prices, openingHours)

    const messages = [
      { role: "system", content: systemPrompt },
      ...history,
      { role: "user", content: message },
    ]

    // Main reply and card selection run in parallel; card selection degrades
    // silently to "no cards" if the model can't produce structured output.
    const [completion, cards] = await Promise.all([
      openai.chat.completions.create(
        {
          model: CHAT_MODEL,
          reasoning_effort: "none",
          messages: messages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
        },
        { timeout: 30000, maxRetries: 1 },
      ),
      selectChatCards({
        openai,
        locale,
        hiddenSections,
        userMessage: message,
        history,
      }),
    ])

    const text = completion.choices[0]?.message?.content || ""
    if (!text.trim()) {
      console.error("[chat] The model returned no answer")
      return NextResponse.json({ error: errors.unavailable }, { status: 502 })
    }

    // Saved after the answer is sent: after() keeps the serverless function
    // alive until it ends, and the visitor does not wait for the database.
    const userAgent = req.headers.get("user-agent")
    const entry = { sessionId: session.id, locale, userAgent, userMessage: message, botResponse: text }
    after(() => logChatMessage(entry))

    return NextResponse.json({ text, cards, sessionToken: session.token })
  } catch (error: unknown) {
    console.error("Chat API Error:", error)
    // Quota/invalid-key details belong in server logs, not a visitor-facing chat.
    return NextResponse.json({ error: chatErrors[locale].unavailable }, { status: 503 })
  }
}
