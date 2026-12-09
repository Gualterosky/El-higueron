import "server-only"
import { renderSVG } from "uqr"
import { phoneCodeMessage } from "@/lib/auth/phone-code-format"
import { whatsappUrl } from "@/lib/legal-info"

/** What the person sees to send the code. Only the owner of the request receives it. */
export type PhoneCodeView = {
  code: string
  /** The number that must send it (E.164). */
  phone: string
  /** wa.me link to the business number with the message already written. */
  link: string
  /** Data URL of a QR with the same link, for people on a computer. */
  qrImage: string
}

export function buildPhoneCodeView(code: string, phone: string, locale?: string | null): PhoneCodeView {
  const link = whatsappUrl(phoneCodeMessage(code, locale ?? undefined))
  const svg = renderSVG(link, { ecc: "M", border: 2 })
  return {
    code,
    phone,
    link,
    qrImage: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
  }
}
