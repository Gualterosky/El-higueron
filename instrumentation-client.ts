import { reportClientError } from "@/lib/monitoring/client"

/** Browser errors that nobody caught. Next loads this before the page starts. */
window.addEventListener("error", (event) => {
  // Errors of images and scripts that do not load have no `error`: not useful here.
  if (event.error) reportClientError(event.error, "window")
})

window.addEventListener("unhandledrejection", (event) => {
  if (event.reason instanceof Error) reportClientError(event.reason, "promise")
})
