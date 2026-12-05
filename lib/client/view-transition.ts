import { flushSync } from "react-dom"

/**
 * Applies a React state change inside a browser view transition, so an element with
 * the same `view-transition-name` before and after moves and grows instead of
 * jumping. Without support, or when the person asked for less motion, the change
 * happens at once. Returns the transition to wait for its end (null without one).
 *
 * For navigations use React's `<ViewTransition>` instead: Next.js starts those itself
 * (system_architecture.md, section 31).
 */
export function withViewTransition(update: () => void): ViewTransition | null {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (!document.startViewTransition || reduced || document.hidden) {
    update()
    return null
  }
  const transition = document.startViewTransition(() => flushSync(update))
  // A transition skipped by a newer one still applies its change: nothing to report.
  transition.ready.catch(() => {})
  transition.finished.catch(() => {})
  return transition
}
