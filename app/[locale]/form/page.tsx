import type { Metadata } from "next"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { ExternalContentGate } from "@/components/external-media-consent"
import { assertSectionVisible } from "@/lib/site-settings"

type Props = {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Meta" })

  return {
    title: t("formTitle"),
    description: t("formDescription"),
  }
}

export default async function FormPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("formulario", locale)
  const t = await getTranslations("Form")

  return (
    <section className="min-h-screen bg-beige py-16 lg:py-24">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl bg-white shadow-md">
          <div className="border-b border-border px-6 py-5">
            <h1 className="text-2xl font-bold text-forest">{t("iframeTitle")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t("privacyNote")}</p>
          </div>
          <ExternalContentGate
            provider="Google Forms"
            href="https://docs.google.com/forms/d/e/1FAIpQLSdZ5dywE09D_xcrcbpfr1GeKaozagYXcpr8tNywqrqJ_Aubig/viewform"
          >
          <iframe
            src="https://docs.google.com/forms/d/e/1FAIpQLSdZ5dywE09D_xcrcbpfr1GeKaozagYXcpr8tNywqrqJ_Aubig/viewform?embedded=true"
            width="100%"
            height="900"
            frameBorder="0"
            marginHeight={0}
            marginWidth={0}
            title={t("iframeTitle")}
            className="block"
          >
            {t("loading")}
          </iframe>
          </ExternalContentGate>
        </div>
      </div>
    </section>
  )
}
