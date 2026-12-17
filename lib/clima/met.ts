import { z } from "zod"
import type { Forecast, ForecastPoint } from "./types"

/**
 * MET Norway, Locationforecast 2.0 (section 44.2): free, no key, CC BY 4.0. Its rules: credit
 * on screen, at most 4 decimals in the coordinates, a User-Agent that says who asks, and not
 * asking again before `Expires`. Only the server calls it.
 */

export const PARK = { latitude: 4.5636, longitude: -73.9726, altitude: 3050 } as const

const URL_MET =
  `https://api.met.no/weatherapi/locationforecast/2.0/complete` +
  `?lat=${PARK.latitude}&lon=${PARK.longitude}&altitude=${PARK.altitude}`

const TIMEOUT_MS = 10_000
/** Used when MET_USER_AGENT is empty. It does not say whose site it is. */
const GENERIC_USER_AGENT = "park-weather-page/1.0"

const period = z.object({
  details: z
    .object({
      precipitation_amount: z.number().optional(),
      air_temperature_max: z.number().optional(),
      air_temperature_min: z.number().optional(),
    })
    .optional(),
})

const responseSchema = z.object({
  properties: z.object({
    meta: z.object({ updated_at: z.string() }),
    timeseries: z
      .array(
        z.object({
          time: z.string(),
          data: z.object({
            instant: z.object({
              details: z.object({
                air_temperature: z.number(),
                cloud_area_fraction: z.number().optional(),
                wind_speed: z.number().optional(),
              }),
            }),
            next_1_hours: period.optional(),
            next_6_hours: period.optional(),
          }),
        }),
      )
      .min(1),
  }),
})

/** Keeps only what the site uses: the full answer has more than 80 steps with 20 values each. */
export function parseForecast(raw: unknown): Forecast {
  const { properties } = responseSchema.parse(raw)
  const points = properties.timeseries.flatMap(({ time, data }): ForecastPoint[] => {
    const hourly = data.next_1_hours?.details?.precipitation_amount !== undefined
    const step = hourly ? data.next_1_hours : data.next_6_hours
    // The last step has no period after it: nothing to add up.
    if (step?.details?.precipitation_amount === undefined) return []
    const now = data.instant.details
    return [
      {
        time,
        hours: hourly ? 1 : 6,
        temp: now.air_temperature,
        min: hourly ? null : (step.details.air_temperature_min ?? null),
        max: hourly ? null : (step.details.air_temperature_max ?? null),
        rain: step.details.precipitation_amount,
        clouds: now.cloud_area_fraction ?? null,
        // m/s → km/h
        wind: (now.wind_speed ?? 0) * 3.6,
      },
    ]
  })
  return { updatedAt: properties.meta.updated_at, points }
}

export type MetAnswer = {
  /** null = the forecast did not change since `lastModified`. */
  forecast: Forecast | null
  expires: Date | null
  lastModified: string | null
}

function toDate(header: string | null): Date | null {
  const time = header ? Date.parse(header) : Number.NaN
  return Number.isNaN(time) ? null : new Date(time)
}

/** Throws when MET does not answer, answers with an error or sends something unknown. */
export async function fetchMetForecast(
  lastModified: string | null,
  fetcher: typeof fetch = fetch,
): Promise<MetAnswer> {
  const response = await fetcher(URL_MET, {
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      Accept: "application/json",
      "User-Agent": process.env.MET_USER_AGENT?.trim() || GENERIC_USER_AGENT,
      ...(lastModified ? { "If-Modified-Since": lastModified } : {}),
    },
  })
  const expires = toDate(response.headers.get("expires"))
  if (response.status === 304) return { forecast: null, expires, lastModified }
  if (!response.ok) throw new Error(`MET Norway answered ${response.status}`)
  return {
    forecast: parseForecast(await response.json()),
    expires,
    lastModified: response.headers.get("last-modified"),
  }
}
