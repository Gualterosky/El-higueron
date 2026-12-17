/**
 * Caminatas cortas con mapa (Beta, system_architecture.md section 45.10). A track is a list of
 * [latitude, longitude, elevation] taken from a GPX file. Everything here is pure: the browser reads
 * the file and sends only the simplified points; the server checks and measures them again.
 */

export const DIFFICULTIES = ["easy", "medium", "hard"] as const
export type Difficulty = (typeof DIFFICULTIES)[number]
export const isDifficulty = (value: string): value is Difficulty => (DIFFICULTIES as readonly string[]).includes(value)

export type TrackPoint = [lat: number, lon: number, ele: number]

export const MAX_POINTS = 200
export const MAX_NAME_LENGTH = 60
export const MAX_NOTES_LENGTH = 400
const EARTH_RADIUS_M = 6_371_000
/** Elevation changes smaller than this are GPS noise, not climbing. */
const NOISE_M = 3

const toRad = (degrees: number) => (degrees * Math.PI) / 180

export function distanceM(a: TrackPoint, b: TrackPoint): number {
  const dLat = toRad(b[0] - a[0])
  const dLon = toRad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Reads the points of a GPX text (track or route points). `hasElevation` is false when any point has no `<ele>`. */
export function parseGpx(text: string): { points: TrackPoint[]; hasElevation: boolean } {
  const points: TrackPoint[] = []
  let hasElevation = true
  const pattern = /<(trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g
  for (const match of text.matchAll(pattern)) {
    const lat = Number(/\blat\s*=\s*["']([^"']+)["']/.exec(match[2])?.[1])
    const lon = Number(/\blon\s*=\s*["']([^"']+)["']/.exec(match[2])?.[1])
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const eleText = match[3] ? /<ele>\s*([^<\s]+)\s*<\/ele>/.exec(match[3])?.[1] : undefined
    const ele = eleText === undefined ? Number.NaN : Number(eleText)
    if (!Number.isFinite(ele)) hasElevation = false
    points.push([lat, lon, Number.isFinite(ele) ? ele : 0])
  }
  return { points, hasElevation }
}

/** At most `max` points, evenly spread, always keeping the first and the last. */
export function simplify(points: TrackPoint[], max = 150): TrackPoint[] {
  if (points.length <= max) return points
  return Array.from({ length: max }, (_, index) => points[Math.round((index * (points.length - 1)) / (max - 1))])
}

/** Checks what a client sent: 2 to 200 well-formed points. */
export function validPoints(raw: unknown): raw is TrackPoint[] {
  return (
    Array.isArray(raw) &&
    raw.length >= 2 &&
    raw.length <= MAX_POINTS &&
    raw.every(
      (point) =>
        Array.isArray(point) &&
        point.length === 3 &&
        point.every((value) => typeof value === "number" && Number.isFinite(value)) &&
        Math.abs(point[0]) <= 90 &&
        Math.abs(point[1]) <= 180 &&
        point[2] >= -500 &&
        point[2] <= 9000,
    )
  )
}

/** Length and climbing of a track. Climbing ignores small ups and downs. */
export function trackStats(points: TrackPoint[]): { distanceM: number; gainM: number } {
  let distance = 0
  let gain = 0
  let ref = points[0]?.[2] ?? 0
  for (let index = 1; index < points.length; index++) {
    distance += distanceM(points[index - 1], points[index])
    const ele = points[index][2]
    if (ele - ref > NOISE_M) {
      gain += ele - ref
      ref = ele
    } else if (ref - ele > NOISE_M) {
      ref = ele
    }
  }
  return { distanceM: Math.round(distance), gainM: Math.round(gain) }
}

/** Walking time: 4 km/h plus 10 minutes for every 100 m of climbing, rounded to 5 minutes. An estimate. */
export function estimateMinutes(distance: number, gain: number): number {
  const minutes = (distance / 1000 / 4) * 60 + (gain / 100) * 10
  return Math.max(5, Math.round(minutes / 5) * 5)
}

/** The route as an SVG path that fits `width` × `height`, keeping its proportions. */
export function routePath(points: TrackPoint[], width: number, height: number, pad = 14): { d: string; start: [number, number]; end: [number, number] } {
  const lats = points.map((p) => p[0])
  const lons = points.map((p) => p[1])
  const minLat = Math.min(...lats)
  const minLon = Math.min(...lons)
  const cos = Math.cos(toRad((minLat + Math.max(...lats)) / 2))
  const spanX = Math.max(1e-9, (Math.max(...lons) - minLon) * cos)
  const spanY = Math.max(1e-9, Math.max(...lats) - minLat)
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY)
  const offsetX = (width - spanX * scale) / 2
  const offsetY = (height - spanY * scale) / 2
  const at = (p: TrackPoint): [number, number] => [
    Number((offsetX + (p[1] - minLon) * cos * scale).toFixed(1)),
    Number((height - offsetY - (p[0] - minLat) * scale).toFixed(1)),
  ]
  const xy = points.map(at)
  return { d: xy.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x} ${y}`).join(" "), start: xy[0], end: xy[xy.length - 1] }
}

/** Elevation against distance, as the points of a polyline that fits `width` × `height`. Empty when the track is flat. */
export function profilePoints(points: TrackPoint[], width: number, height: number): string {
  const eles = points.map((p) => p[2])
  const min = Math.min(...eles)
  const range = Math.max(...eles) - min
  if (range < 1) return ""
  const cumulative = [0]
  for (let index = 1; index < points.length; index++) cumulative.push(cumulative[index - 1] + distanceM(points[index - 1], points[index]))
  const total = cumulative[cumulative.length - 1] || 1
  return points
    .map((p, index) => `${((cumulative[index] / total) * width).toFixed(1)},${(height - 4 - ((p[2] - min) / range) * (height - 8)).toFixed(1)}`)
    .join(" ")
}
