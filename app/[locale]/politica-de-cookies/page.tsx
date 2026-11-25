import { CookiePreferences } from "@/components/external-media-consent"
import { LegalDocument, getLegalMetadata } from "@/components/legal-document"

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props) {
  return getLegalMetadata((await params).locale, "cookies")
}

export default async function CookiesPage({ params }: Props) {
  return (
    <LegalDocument locale={(await params).locale} document="cookies">
      <CookiePreferences />
    </LegalDocument>
  )
}
