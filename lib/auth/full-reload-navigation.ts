/**
 * Hard navigation after sign-in, registration or a forced password change.
 *
 * Intentionally a full page load, not `router.push()`: the soft navigation
 * that was used before (commit 1b1c5e6) could leave /admin blank in
 * production because the router cache and server components still carried
 * the anonymous session. A full load makes proxy.ts and every layout read the
 * fresh session cookie.
 *
 * The destination is built as an absolute same-origin URL, so it is still an
 * internal route but not a relative `location.assign()` (what the
 * `@next/next/no-location-assign-relative-destination` rule warns about).
 * Client-only: call it from event handlers, never during render.
 */
export function navigateWithFullReload(locale: string, path: string) {
  const url = new URL(`/${locale}${path}`, window.location.origin)
  window.location.assign(url.href)
}
