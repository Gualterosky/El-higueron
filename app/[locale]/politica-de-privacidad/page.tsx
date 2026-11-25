import { LegalDocument, getLegalMetadata } from "@/components/legal-document"

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props) {
  return getLegalMetadata((await params).locale, "privacy")
}

export default async function PrivacyPage({ params }: Props) {
  return <LegalDocument locale={(await params).locale} document="privacy" />
}
