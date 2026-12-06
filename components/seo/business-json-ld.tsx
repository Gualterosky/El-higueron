import { getTranslations } from "next-intl/server"
import { MAPS_URL } from "@/components/content/site-map"
import { getSiteUrl } from "@/lib/email/resend"
import { LEGAL_INFO } from "@/lib/legal-info"
import { photoUrl } from "@/lib/media/photos"
import { getSiteSettings } from "@/lib/site-settings"
import { SEASON_LOGOS } from "@/lib/site-settings/season-logo"

/**
 * Structured data (schema.org JSON-LD) about the business, for Google and AI tools.
 * It lives on the home page only, the one page that stands for the whole place.
 * Prices and hours come from the panel, so they never fall behind the site.
 * Section 32.7 of system_architecture.md explains each field.
 */

/** Center of the Google Maps embed of the profile (components/content/site-map.tsx). */
const GEO = { latitude: 4.563569, longitude: -73.973316 }

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
const WEEKENDS = ["Saturday", "Sunday", "PublicHolidays"]

export async function BusinessJsonLd({ locale }: { locale: string }) {
  const [t, settings] = await Promise.all([
    getTranslations({ locale, namespace: "StructuredData" }),
    getSiteSettings(),
  ])
  const site = getSiteUrl()
  const { prices, openingHours } = settings
  const offer = (name: string, price: number, unit: string) => ({
    "@type": "Offer",
    name,
    price,
    priceCurrency: "COP",
    description: unit,
  })

  const data = {
    "@context": "https://schema.org",
    // A campground that is also a sports venue (climbing wall and boulders).
    "@type": ["Campground", "SportsActivityLocation"],
    "@id": `${site}/#negocio`,
    // Same name as the Google Maps profile, so Google joins both.
    name: "Camping El Higuerón",
    alternateName: ["El Higuerón", "El Higuerón Choachí"],
    legalName: LEGAL_INFO.razonSocial,
    taxID: LEGAL_INFO.nit,
    identifier: { "@type": "PropertyValue", name: "RNT", value: LEGAL_INFO.rnt },
    description: t("description"),
    url: `${site}/${locale}`,
    telephone: LEGAL_INFO.phone,
    email: LEGAL_INFO.email,
    image: [photoUrl("mountainMist"), photoUrl("tentMist"), photoUrl("wallTwoClimbers")],
    logo: `${site}${SEASON_LOGOS.invierno.src}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: "Vereda Aguadulce, vía Bogotá–Choachí PR 6+100, ruta 4006A (km 23)",
      addressLocality: "Choachí",
      addressRegion: "Cundinamarca",
      addressCountry: "CO",
    },
    geo: { "@type": "GeoCoordinates", ...GEO },
    hasMap: MAPS_URL,
    sameAs: [MAPS_URL],
    openingHoursSpecification: [
      { "@type": "OpeningHoursSpecification", dayOfWeek: WEEKDAYS, opens: openingHours.weekdays.open, closes: openingHours.weekdays.close },
      { "@type": "OpeningHoursSpecification", dayOfWeek: WEEKENDS, opens: openingHours.weekends.open, closes: openingHours.weekends.close },
    ],
    currenciesAccepted: "COP",
    priceRange: `COP ${Math.min(prices.climbing, prices.camping)}–${Math.max(prices.climbing, prices.camping)}`,
    publicAccess: true,
    isAccessibleForFree: false,
    amenityFeature: (["wall", "boulder", "camping", "tentRental", "gearRental", "parking"] as const).map((key) => ({
      "@type": "LocationFeatureSpecification",
      name: t(`amenities.${key}`),
      value: true,
    })),
    makesOffer: [
      offer(t("offers.camping"), prices.camping, t("offers.campingUnit")),
      offer(t("offers.climbing"), prices.climbing, t("offers.climbingUnit")),
      offer(t("offers.parkingCar"), prices.parkingCar, t("offers.parkingUnit")),
      offer(t("offers.parkingMotorcycle"), prices.parkingMotorcycle, t("offers.parkingUnit")),
    ],
  }

  return (
    <script
      type="application/ld+json"
      // `<` is escaped so no text inside the data can close the tag (Next.js JSON-LD guide).
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  )
}
