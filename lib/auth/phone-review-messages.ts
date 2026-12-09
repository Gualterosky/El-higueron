/**
 * Pure: the WhatsApp messages that the team sends by hand after deciding a phone request
 * (system_architecture.md 35). In the language the person used on the site.
 */

type Purpose = "registro" | "cuenta" | "perfil" | "recuperar"
type Locale = "es" | "en"

const asLocale = (locale: string | null | undefined): Locale => (locale === "en" ? "en" : "es")

export function verifiedMessage(input: { purpose: Purpose | string; name: string; phone: string; locale?: string | null }) {
  const { name, phone } = input
  if (asLocale(input.locale) === "en") {
    return input.purpose === "recuperar"
      ? `Hi ${name}, changing the password of your El Higuerón account (${phone}) is now enabled. Go to "I forgot my password", type your phone and the code you sent us, and choose a new password. Don't share your password with anyone. If this wasn't you, tell us in this chat.`
      : `Hi ${name}, we verified your number ${phone} at El Higuerón. If this wasn't you, tell us in this chat.`
  }
  return input.purpose === "recuperar"
    ? `Hola ${name}, se habilitó el cambio de contraseña de tu cuenta de El Higuerón (${phone}). Entra a "Olvidé mi contraseña", escribe tu celular y el código que nos enviaste, y elige una contraseña nueva. No compartas tu contraseña con nadie. Si no fuiste tú, avísanos por este chat.`
    : `Hola ${name}, verificamos tu número ${phone} en El Higuerón. Si no fuiste tú, avísanos por este chat.`
}

export function rejectedMessage(input: { name: string | null; phone: string; locale?: string | null }) {
  const greeting = input.name ? ` ${input.name}` : ""
  return asLocale(input.locale) === "en"
    ? `Hi${greeting}, we couldn't verify your number ${input.phone} at El Higuerón: the code didn't match or it came from another number. You can ask for a new one on the site.`
    : `Hola${greeting}, no pudimos verificar tu número ${input.phone} en El Higuerón: el código no coincide o llegó desde otro número. Puedes pedir uno nuevo en la página.`
}

/** wa.me link to the person's phone with the text already written. */
export function whatsappTo(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`
}
