import "server-only"
import { countPendingPhoneRequests, listPhoneRequests, type PhoneRequestListItem } from "@/lib/auth/phone-codes"
import { rejectedMessage, verifiedMessage, whatsappTo } from "@/lib/auth/phone-review-messages"
import { db } from "@/lib/db"

/** Requests waiting for the team, for the "Verifications" menu entry. Never breaks the panel. */
export async function getPendingPhoneReviews(): Promise<number> {
  try {
    return await countPendingPhoneRequests({ db })
  } catch (error) {
    console.error("[phone-review] count failed:", error)
    return 0
  }
}

/** "Verifications (3)": the label of the menu entry with what is waiting. */
export function withPendingCount(label: string, pending: number): string {
  return pending > 0 ? `${label} (${pending})` : label
}

export type PhoneReviewItem = PhoneRequestListItem & {
  /** The message to send again, if the reviewer closed the window before sending it. */
  messageLink: string | null
}

function messageLink(item: PhoneRequestListItem): string | null {
  if (!item.userId) return null
  if (item.status === "verified") {
    const text = verifiedMessage({ purpose: item.purpose, name: item.userName ?? "", phone: item.phone, locale: item.locale })
    return whatsappTo(item.phone, text)
  }
  if (item.status === "rejected") {
    return whatsappTo(item.phone, rejectedMessage({ name: item.userName, phone: item.phone, locale: item.locale }))
  }
  return null
}

/** What /admin/verificaciones and /staff/verificaciones show. */
export async function getPhoneReviews(): Promise<{ pending: PhoneReviewItem[]; history: PhoneReviewItem[] }> {
  const { pending, history } = await listPhoneRequests({ db })
  return {
    pending: pending.map((item) => ({ ...item, messageLink: null })),
    history: history.map((item) => ({ ...item, messageLink: messageLink(item) })),
  }
}
