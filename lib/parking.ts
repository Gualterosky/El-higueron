/**
 * Parking fees in COP, given by the owner on 2026-12-04. One place for every page that shows
 * them (preguntas frecuentes, /tarifas, /visita) and for the chatbot (system_architecture.md,
 * section 26.12). Not editable from the panel yet: change them here.
 */
export const PARKING_PRICES = {
  car: 5_000,
  motorcycle: 2_000,
} as const
