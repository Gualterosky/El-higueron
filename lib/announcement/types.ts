export const ANNOUNCEMENT_FREQUENCIES = ["always", "once", "daily"] as const

export type AnnouncementFrequency = (typeof ANNOUNCEMENT_FREQUENCIES)[number]

export function isAnnouncementFrequency(
  value: string,
): value is AnnouncementFrequency {
  return (ANNOUNCEMENT_FREQUENCIES as readonly string[]).includes(value)
}

/** Full editable announcement config (admin panel shape). */
export type AnnouncementConfig = {
  enabled: boolean
  titleEs: string
  titleEn: string
  subtitleEs: string
  subtitleEn: string
  bodyEs: string
  bodyEn: string
  ctaLabelEs: string
  ctaLabelEn: string
  ctaUrl: string
  ctaNewTab: boolean
  imageUrl: string
  imageAlt: string
  /** ISO UTC strings (e.g. 2026-01-31T18:00:00.000Z) or empty when not scheduled. */
  startsAt: string
  endsAt: string
  frequency: AnnouncementFrequency
  delaySeconds: number
  version: number
}

/** Locale-resolved payload sent to the public modal. */
export type AnnouncementPayload = {
  version: number
  title: string
  subtitle: string
  body: string
  ctaLabel: string
  ctaUrl: string
  ctaNewTab: boolean
  imageUrl: string
  imageAlt: string
  frequency: AnnouncementFrequency
  delaySeconds: number
  /** Display window (ISO UTC or ""). Public pages can be static, so the browser
   *  must re-check it: see isWithinAnnouncementWindow. */
  startsAt: string
  endsAt: string
}

export const DEFAULT_ANNOUNCEMENT: AnnouncementConfig = {
  enabled: false,
  titleEs: "",
  titleEn: "",
  subtitleEs: "",
  subtitleEn: "",
  bodyEs: "",
  bodyEn: "",
  ctaLabelEs: "",
  ctaLabelEn: "",
  ctaUrl: "",
  ctaNewTab: false,
  imageUrl: "",
  imageAlt: "",
  startsAt: "",
  endsAt: "",
  frequency: "once",
  delaySeconds: 2,
  version: 1,
}

export const MAX_ANNOUNCEMENT_DELAY_SECONDS = 60

/** Locale-resolved view of the config, without checking schedule or enabled flag. */
export function toAnnouncementPayload(
  config: AnnouncementConfig,
  locale: string,
): AnnouncementPayload {
  const isEnglish = locale === "en"
  const pick = (es: string, en: string) => {
    const value = isEnglish ? en || es : es || en
    return value.trim()
  }

  return {
    version: config.version,
    title: pick(config.titleEs, config.titleEn),
    subtitle: pick(config.subtitleEs, config.subtitleEn),
    body: pick(config.bodyEs, config.bodyEn),
    ctaLabel: pick(config.ctaLabelEs, config.ctaLabelEn),
    ctaUrl: config.ctaUrl.trim(),
    ctaNewTab: config.ctaNewTab,
    imageUrl: config.imageUrl.trim(),
    imageAlt: config.imageAlt.trim(),
    frequency: config.frequency,
    delaySeconds: config.delaySeconds,
    startsAt: config.startsAt,
    endsAt: config.endsAt,
  }
}

export function isWithinAnnouncementWindow(
  { startsAt, endsAt }: Pick<AnnouncementConfig, "startsAt" | "endsAt">,
  now: Date = new Date(),
): boolean {
  const start = Date.parse(startsAt)
  const end = Date.parse(endsAt)
  if (!Number.isNaN(start) && now.getTime() < start) return false
  return Number.isNaN(end) || now.getTime() <= end
}

/** True when there is something to publish and it has not ended yet. The start
 *  date is left to the browser (isWithinAnnouncementWindow): a static page is
 *  not rendered again when that moment arrives. */
export function isAnnouncementPublishable(
  config: AnnouncementConfig,
  now: Date = new Date(),
): boolean {
  if (!config.enabled) return false

  const hasContent = [
    config.titleEs,
    config.titleEn,
    config.bodyEs,
    config.bodyEn,
    config.imageUrl,
  ].some((value) => value.trim())
  if (!hasContent) return false

  return isWithinAnnouncementWindow({ startsAt: "", endsAt: config.endsAt }, now)
}
