import { NextResponse } from "next/server"
import OpenAI from "openai"
import fs from "fs"
import path from "path"
import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import { db } from "@/lib/db"
import { chatMessage, chatSession } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { getSiteSettings } from "@/lib/site-settings"
import { formatCop } from "@/lib/reservas/pricing"
import { consentInsert } from "@/lib/privacy/consent"
import {
  buildCardsCatalogPrompt,
  MAX_CHAT_CARDS,
  resolveChatCards,
} from "@/lib/chat/interactive-content"
import type { ChatCard } from "@/lib/chat/types"
import type { HiddenSections, SitePrices } from "@/lib/site-settings/types"

const chatErrors = {
  es: esMessages.Chat.api,
  en: enMessages.Chat.api,
} as const

const MAX_MESSAGE_LENGTH = 2000
const MAX_HISTORY_MESSAGES = 20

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

function getSystemInstructions(locale: string, prices: SitePrices): string {
  const isEn = locale === "en"
  const knowledge = loadKnowledge(locale)
  const rateRule = isEn
    ? `Current entry fees (COP): climbing ${formatCop(prices.climbing, "en")} per person per day (wall and boulder); camping ${formatCop(prices.camping, "en")} per person per night. These fees are the current source of truth; do not quote older rates from the knowledge base.`
    : `Tarifas vigentes de ingreso (COP): escalada ${formatCop(prices.climbing)} por persona por día (muro y boulder); camping ${formatCop(prices.camping)} por persona por noche. Estas tarifas son la fuente de verdad actual; no cites tarifas antiguas de la memoria.`

  const languageRule = isEn
    ? `Always respond in English, warmly and clearly. If the knowledge base is in Spanish, translate facts into natural English. Keep proper nouns (El Higuerón, Bendito Sea, Choachí) unchanged.`
    : `Responde siempre en español y de manera amable.`

  const contentRules = isEn
    ? `Important clarifications:
- /reservas is ONLY for booking camping; climbing and gear rental do not require a reservation (they are handled on site).
- Rental prices and gear availability in the knowledge base may be outdated: point users to the equipment page for current figures and do not promise exact rental prices or stock.
- Do not present upcoming events as confirmed if they have no defined date.`
    : `Aclaraciones importantes:
- /reservas es SOLO para reservar camping; la escalada y la renta de equipos no requieren reserva (se gestionan en el sitio).
- Los precios de renta y la disponibilidad de equipos del documento pueden estar desactualizados: remite a la página de equipos para las cifras vigentes y no prometas stock ni precios exactos de renta.
- No presentes eventos próximos como confirmados si no tienen fecha definida.`

  if (!knowledge) {
    return `
Eres "Mr. Gaque", el sabio y cálido asesor virtual de "Camping El Higuerón" en Choachí, Cundinamarca.
${languageRule}
${rateRule}
${contentRules}
Si no tienes información específica o no está en la base de conocimientos, responde:
"Lo siento, no tengo esa información registrada en este momento. Por favor, comunícate directamente a nuestras líneas de atención autorizadas para brindarte soporte detallado."
e invita al usuario a contactar por WhatsApp: +57 3172973537.
`
  }

  return `${languageRule}\n${rateRule}\n${contentRules}\n\n${knowledge}`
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

    const completion = await openai.chat.completions.create({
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
    })

    const raw = completion.choices[0]?.message?.content || "{}"
    const parsed = JSON.parse(raw) as { cardIds?: unknown }
    return resolveChatCards(parsed.cardIds, locale, hiddenSections)
  } catch (error) {
    console.warn("Chat card selection failed:", error)
    return []
  }
}

/** Persist the session (upsert) and save the message pair — errors are swallowed so they never break the chat. */
async function logChatMessage(opts: {
  sessionId: string
  locale: string
  userAgent: string | null
  userMessage: string
  botResponse: string
}) {
  try {
    const { sessionId, locale, userAgent, userMessage, botResponse } = opts

    const existing = await db
      .select({ id: chatSession.id })
      .from(chatSession)
      .where(eq(chatSession.id, sessionId))
      .limit(1)

    const now = new Date()

    if (existing.length === 0) {
      await db.insert(chatSession).values({
        id: sessionId,
        locale,
        userAgent,
        createdAt: now,
        updatedAt: now,
      })
    } else {
      await db
        .update(chatSession)
        .set({ updatedAt: now, locale })
        .where(eq(chatSession.id, sessionId))
    }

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
    const body = await req.json()
    const { message, history, locale: bodyLocale, sessionId, privacyConsent } = body
    locale = bodyLocale === "en" ? "en" : "es"
    const errors = chatErrors[locale]

    if (privacyConsent !== true) {
      return NextResponse.json({ error: errors.privacyRequired }, { status: 400 })
    }
    if (typeof message !== "string" || message.trim().length === 0) {
      return NextResponse.json({ error: errors.missingKey }, { status: 400 })
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json({ error: errors.missingKey }, { status: 413 })
    }

    const openai = getOpenAiClient()
    if (!openai) {
      return NextResponse.json({ error: errors.missingKey }, { status: 500 })
    }

    // Record the visitor's decision before sending their message to OpenAI.
    await consentInsert("chat", typeof sessionId === "string" && sessionId.length <= 100 ? sessionId : crypto.randomUUID())
    const { prices, hiddenSections } = await getSiteSettings()
    const systemPrompt = getSystemInstructions(locale, prices)

    const formattedHistory = (Array.isArray(history) ? history : [])
      .slice(-MAX_HISTORY_MESSAGES)
      .map((msg: { role?: string; parts?: { text?: string }[]; content?: string }) => {
        const text = msg.parts?.[0]?.text || msg.content || ""
        return {
          role: msg.role === "model" || msg.role === "assistant" ? "assistant" : "user",
          content: String(text).slice(0, MAX_MESSAGE_LENGTH),
        }
      })

    const messages = [
      { role: "system", content: systemPrompt },
      ...formattedHistory,
      { role: "user", content: message },
    ]

    // Main reply and card selection run in parallel; card selection degrades
    // silently to "no cards" if the model can't produce structured output.
    const [completion, cards] = await Promise.all([
      openai.chat.completions.create({
        model: CHAT_MODEL,
        reasoning_effort: "none",
        messages: messages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      }),
      selectChatCards({
        openai,
        locale,
        hiddenSections,
        userMessage: message,
        history: formattedHistory,
      }),
    ])

    const text = completion.choices[0]?.message?.content || ""

    // Persist conversation asynchronously — never fail the response over this
    if (sessionId && typeof sessionId === "string" && sessionId.length > 0) {
      const userAgent = req.headers.get("user-agent")
      void logChatMessage({ sessionId, locale, userAgent, userMessage: message, botResponse: text })
    }

    return NextResponse.json({ text, cards })
  } catch (error: unknown) {
    console.error("Chat API Error:", error)
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status?: number }).status) || 500
        : 500

    const errors = chatErrors[locale]
    let errorMessage = errors.unavailable
    if (status === 429) errorMessage = errors.quota
    else if (status === 401) errorMessage = errors.invalidKey

    // Do not leak internal error details (API messages, stack info) to the client.
    return NextResponse.json({ error: errorMessage }, { status })
  }
}
