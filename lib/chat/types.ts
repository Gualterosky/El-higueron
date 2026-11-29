/** A visual card the chatbot can attach to a reply. Every field is resolved
 *  server-side from the curated catalog in lib/chat/interactive-content.ts —
 *  the model only picks ids, never URLs, image sources or markup. */
export type ChatCard = {
  id: string
  title: string
  href: string
  imageUrl: string | null
  imageAlt: string
  ctaLabel: string
}

export type ChatLocale = "es" | "en"
