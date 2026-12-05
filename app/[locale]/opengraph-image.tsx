/* eslint-disable @next/next/no-img-element -- next/og draws plain <img>; next/image does not work here */
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { createTranslator, hasLocale } from "next-intl"
import sharp from "sharp"
import { routing } from "@/i18n/routing"
import { photoUrl } from "@/lib/media/photos"
import en from "@/messages/en.json"
import es from "@/messages/es.json"
import { getSiteSettings } from "@/lib/site-settings"
import { SEASON_ICON_FILES } from "@/lib/site-settings/season-logo-files"

/**
 * Picture shown when a link of the site is shared (WhatsApp, Facebook, X…).
 * It covers every page of the language, unless a page brings its own.
 * Rendered as PNG by next/og and served as JPEG: WhatsApp skips heavy pictures, and a
 * photo in PNG weighs more than 1 MB (system_architecture.md, section 31).
 */

const SIZE = { width: 1200, height: 630 }

// Brand lettering (SIL OFL, see assets/fonts). Read once: it does not change per request.
const fonts = Promise.all([
  readFile(join(process.cwd(), "assets/fonts/JotiOne-Regular.ttf")),
  readFile(join(process.cwd(), "assets/fonts/FacultyGlyphic-Regular.ttf")),
])

// next-intl's getTranslations reads the request headers, which generateImageMetadata
// does not have at build time: the texts come straight from the message files.
const MESSAGES = { es, en }
const metaTexts = (locale: string) => {
  const lang = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale
  return createTranslator({ locale: lang, messages: MESSAGES[lang], namespace: "Meta" })
}

// At most once a day, even if a season change does not reach this picture.
export const revalidate = 86400

export async function generateImageMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const t = metaTexts((await params).locale)
  return [{ id: "main", alt: t("ogImageAlt"), size: SIZE, contentType: "image/jpeg" }]
}

const dataUri = (bytes: ArrayBuffer | Buffer, type: string) =>
  `data:${type};base64,${Buffer.from(bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes).toString("base64")}`

export default async function OpenGraphImage({ params }: { params: Promise<{ locale: string }> }) {
  const t = metaTexts((await params).locale)
  const [settings, [brand, subtitle]] = await Promise.all([getSiteSettings(), fonts])

  const [photo, logo] = await Promise.all([
    fetch(photoUrl("mountainMist")).then((response) => {
      if (!response.ok) throw new Error(`Share picture: photo answered ${response.status}`)
      return response.arrayBuffer()
    }),
    SEASON_ICON_FILES[settings.season].read(),
  ])

  const png = new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", position: "relative", background: "#1f4d2f" }}>
        <img
          src={dataUri(photo, "image/jpeg")}
          alt=""
          width={SIZE.width}
          height={SIZE.height}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 55%" }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            backgroundImage: "linear-gradient(180deg, rgba(10,30,18,0) 35%, rgba(10,30,18,0.88) 100%)",
          }}
        />
        <div style={{ position: "absolute", left: 60, right: 60, bottom: 56, display: "flex", alignItems: "center", gap: 36 }}>
          <div
            style={{
              width: 150,
              height: 150,
              borderRadius: 75,
              background: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <img src={dataUri(logo, "image/svg+xml")} alt="" width={118} height={118} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", color: "#ffffff" }}>
            <div style={{ fontFamily: "Joti One", fontSize: 92, lineHeight: 1 }}>El Higuerón</div>
            <div style={{ fontFamily: "Faculty Glyphic", fontSize: 38, marginTop: 14, color: "#f3efe4" }}>
              {t("ogImageTagline")}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...SIZE,
      fonts: [
        { name: "Joti One", data: brand, style: "normal", weight: 400 },
        { name: "Faculty Glyphic", data: subtitle, style: "normal", weight: 400 },
      ],
    },
  )

  const jpeg = await sharp(Buffer.from(await png.arrayBuffer())).jpeg({ quality: 78, mozjpeg: true }).toBuffer()
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": "image/jpeg" } })
}
