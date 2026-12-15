/**
 * Datos legales del prestador de servicios turísticos.
 * Fuente única de verdad: el número RNT es de exhibición obligatoria en el
 * medio web (normativa colombiana de turismo). Cualquier sitio que muestre
 * identificación legal debe importar desde aquí, nunca hardcodear valores.
 */
export const LEGAL_INFO = {
  razonSocial: "EL HIGUERON CHOACHI S.A.S",
  nombreComercial: "CAMPING EL HIGUERON",
  nit: "902095612",
  rnt: "298927",
  rntVerificationUrl: "https://rnt.confecamaras.co/establecimientos",
  // PR 6+100, ruta 4006A is the address registered at the Cámara de Comercio. Neighbors and
  // road signs still use the old "km 23", so both stay (owner's decision, 2026-12-06).
  address: "Vereda Aguadulce, vía Bogotá–Choachí PR 6+100, ruta 4006A (km 23), Choachí, Cundinamarca, Colombia",
  phone: "+57 317 297 3537",
  email: "kevinleonardogm01@gmail.com",
} as const

/** Date of the last change to any of the four legal documents. lib/legal-info.test.ts checks
 *  that the pages and the chatbot's knowledge base show it. */
export const LEGAL_DOCS_UPDATED = "2026-12-15"

/** WhatsApp chat with the phone above, optionally with a first message already written. */
export function whatsappUrl(message?: string): string {
  const url = `https://wa.me/${LEGAL_INFO.phone.replace(/\D/g, "")}`
  return message ? `${url}?text=${encodeURIComponent(message)}` : url
}
