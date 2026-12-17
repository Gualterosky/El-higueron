import type { WeatherContext } from "./context"

/** The note under the title: when the forecast was asked for and how old it is. */
export function sourceInfo({ state, locale }: Pick<WeatherContext, "state" | "locale">) {
  return {
    checkedAt: new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CO", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "America/Bogota",
    }).format(state.checkedAt),
    status: state.status,
    persisted: state.persisted,
  }
}
