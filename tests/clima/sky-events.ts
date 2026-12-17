import type { SkyEventKind } from "@/lib/clima/types"

/** An eclipse may be years away: its text is checked here, not the day it appears. */
const KINDS: Record<SkyEventKind, "own" | "shower"> = {
  fullMoon: "own",
  fullMoonSaturday: "own",
  newMoonSaturday: "own",
  lunarPartial: "own",
  lunarTotal: "own",
  solarPartial: "own",
  solarBig: "own",
  etaAquariids: "shower",
  perseids: "shower",
  orionids: "shower",
  geminids: "shower",
}

export const SKY_EVENT_TEXTS = [
  ...Object.entries(KINDS).flatMap(([kind, text]) =>
    text === "own" ? [`events.${kind}.title`, `events.${kind}.text`] : [`events.${kind}.title`]),
  "events.showers.dark",
  "events.showers.bright",
]
