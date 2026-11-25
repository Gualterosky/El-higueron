import { LegalDocument, getLegalMetadata } from "@/components/legal-document"

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props) {
  return getLegalMetadata((await params).locale, "terms")
}

export default async function TermsPage({ params }: Props) {
  return <LegalDocument locale={(await params).locale} document="terms" />
}
