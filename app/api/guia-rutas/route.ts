import { GUIDE_FILE_NAME, GUIDE_IMAGE_URL } from "@/lib/muro/guide-image"

export const dynamic = "force-dynamic"

/** Saves the guide of the wall on the visitor's device (system_architecture.md, section 40.3).
 *  The address is fixed: it never fetches anything the visitor asks for. */
export async function GET() {
  try {
    const image = await fetch(GUIDE_IMAGE_URL, { cache: "no-store", signal: AbortSignal.timeout(15_000) })
    if (image.ok && image.body) {
      return new Response(image.body, {
        headers: {
          "content-type": "image/png",
          "content-disposition": `attachment; filename="${GUIDE_FILE_NAME}"`,
          // Kept an hour by the CDN, so most downloads do not run this function.
          "cache-control": "public, max-age=0, s-maxage=3600",
        },
      })
    }
    console.error("[guia-rutas] the image answered", image.status)
  } catch (error) {
    console.error("[guia-rutas] the image did not answer:", error)
  }
  // Better the image on screen than an error page.
  return new Response(null, { status: 302, headers: { location: GUIDE_IMAGE_URL, "cache-control": "no-store" } })
}
