/**
 * Links of the announcement pop-up (button and image). Pure.
 *
 * The administrator can paste a path of this site (`/camping`), the full link of a page of
 * this site, or the link of any other site (`https://…`, or `www.sitio.com/pagina`, which gets
 * `https://`). What is never accepted: `//otro-sitio` (it looks like a path of this site but
 * leaves it), schemes that run code (`javascript:`, `data:`…), line breaks and control characters. A space inside is fine: the names of some images have one.
 */

export const MAX_ANNOUNCEMENT_LINK_LENGTH = 500

export type LinkKind = "button" | "image"

/** "" when the field is empty, null when what was typed is not a usable link. */
export function normalizeAnnouncementLink(raw: unknown, kind: LinkKind = "button"): string | null {
  if (raw === undefined || raw === null) return ""
  if (typeof raw !== "string") return null
  const value = raw.trim()
  if (value === "") return ""
  if (value.length > MAX_ANNOUNCEMENT_LINK_LENGTH || /[^\S ]|[\u0000-\u001f\u007f\\]/.test(value)) return null

  // A path of this site. "//host" and "/\host" would send the visitor to another site.
  if (value.startsWith("/")) return value.startsWith("//") ? null : value

  // Email and phone links make sense only in the button.
  if (/^(mailto|tel):/i.test(value)) return kind === "button" && value.length > value.indexOf(":") + 1 ? value : null

  // Any other scheme ("javascript:", "data:", "ftp:"…). "sitio.com:8080/x" is a host, not a scheme.
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value) && !/^https?:\/\//i.test(value)) return null

  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withScheme)
    // "camping" without a slash is not a site: the person meant "/camping".
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null
    if (url.username || url.password) return null
    return withScheme
  } catch {
    return null
  }
}
