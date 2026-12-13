import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { RoutePageLayout } from "@/components/muro/route-page-layout"
import { RouteQrChoice } from "@/components/muro/route-qr-choice"
import { routing } from "@/i18n/routing"
import { getMuroRoutePath, getMuroRouteSlugs, parseMuroRouteSlug } from "@/lib/muro/routes"
import { getTheCragUrl } from "@/lib/thecrag"

type Props = { params: Promise<{ locale: string; routeSlug: string }> }

/** /muro/MBS01-H is the normal page; /muro/MBS01 is the address on the QR codes at the wall,
 *  which first asks theCrag or El Higuerón (section 17.0). Any other address is a 404. */
export function generateStaticParams() {
  return getMuroRouteSlugs().map((routeSlug) => ({ routeSlug }))
}

export const dynamicParams = false

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, routeSlug } = await params
  const parsed = parseMuroRouteSlug(routeSlug)
  if (!parsed) return {}
  // Both addresses show the same route: Google keeps only the -H one.
  const path = getMuroRoutePath(parsed.route.id)
  return {
    alternates: {
      canonical: `/${locale}${path}`,
      languages: Object.fromEntries(routing.locales.map((l) => [l, `/${l}${path}`])),
    },
  }
}

export default async function MuroRoutePage({ params }: Props) {
  const { locale, routeSlug } = await params
  const parsed = parseMuroRouteSlug(routeSlug)
  if (!parsed) notFound()
  const { route, fromQr } = parsed

  let choice: React.ReactNode = null
  if (fromQr && route.theCragId) {
    const [t, tRoute] = await Promise.all([
      getTranslations({ locale, namespace: "TheCrag.qrChoice" }),
      getTranslations({ locale, namespace: "MuroRoute" }),
    ])
    choice = (
      <RouteQrChoice
        // "?vista=pared": whoever scans the QR gets the quick card first (section 40.4)
        higueronPath={`${getMuroRoutePath(route.id)}?vista=pared`}
        theCragUrl={getTheCragUrl("route", route.theCragId, locale)}
        texts={{
          title: t("title"),
          description: t("description", { name: tRoute(`${route.id}.routeName`), n: route.number }),
          theCrag: t("theCrag"),
          theCragHint: t("theCragHint"),
          higueron: t.rich("higueron", {
            brand: (chunks) => <span className="font-brand">{chunks}</span>,
          }),
          higueronHint: t("higueronHint"),
        }}
      />
    )
  }

  return (
    <>
      <RoutePageLayout routeId={route.id} locale={locale} />
      {choice}
    </>
  )
}
