/**
 * Pure: shared by the server, the forms and the review panel (system_architecture.md 35).
 *
 * Phone codes go the other way round than email codes: the site SHOWS the code and the
 * person SENDS it from their WhatsApp to the business number. Someone of the team checks
 * in the panel that the message came from that number with that code.
 */

/** Without the characters that look alike on a phone screen: O/0, I/1/L. */
export const PHONE_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const PHONE_CODE_LENGTH = 6

const CODE_PATTERN = new RegExp(`^[${PHONE_CODE_ALPHABET}]{${PHONE_CODE_LENGTH}}$`)

/** As the person typed it: lowercase, with spaces or dashes. Null if it is not a code. */
export function normalizePhoneCode(value: unknown): string | null {
  if (typeof value !== "string") return null
  const code = value.slice(0, 40).toUpperCase().replace(/[\s-]/g, "")
  return CODE_PATTERN.test(code) ? code : null
}

/** The text that the WhatsApp button writes for the person. */
export function phoneCodeMessage(code: string, locale?: string): string {
  return locale === "en"
    ? `I'm verifying my number at El Higuerón. Code: ${code}`
    : `Verifico mi número en El Higuerón. Código: ${code}`
}
