/**
 * Which translations travel to the browser.
 *
 * `NextIntlClientProvider` serializes its messages into every page, so the
 * namespaces below are left out when no client component needs them. Server
 * Components are not affected: they read the full JSON on the server.
 *
 * If a client component starts using one of these namespaces, remove it from
 * the list. `pnpm check:i18n` fails when that is forgotten (a missing key is
 * only visible at runtime otherwise).
 */

/** Used only by Server Components: never sent to the browser. */
export const SERVER_ONLY_NAMESPACES = [
  "Escalada",
  "Boulder",
  "Camping",
  "Equipos",
  "Contacto",
  "ElLugar",
  "Historia",
  "Evento",
  "Form",
  "LegalPages",
  "Photos",
] as const

/** Used only inside /admin, /staff and /cuenta: each panel layout adds them. */
export const PANEL_ONLY_NAMESPACES = ["Panel", "Cuenta", "Contacts"] as const

function omit<T extends Record<string, unknown>>(messages: T, names: readonly string[]): Partial<T> {
  return Object.fromEntries(
    Object.entries(messages).filter(([name]) => !names.includes(name)),
  ) as Partial<T>
}

/** Messages for the root provider (every page). */
export function publicClientMessages<T extends Record<string, unknown>>(messages: T) {
  return omit(messages, [...SERVER_ONLY_NAMESPACES, ...PANEL_ONLY_NAMESPACES])
}

/** Messages for the panel layouts: a nested provider replaces the parent's. */
export function panelClientMessages<T extends Record<string, unknown>>(messages: T) {
  return omit(messages, SERVER_ONLY_NAMESPACES)
}
