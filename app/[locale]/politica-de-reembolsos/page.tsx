import { LegalDocument, getLegalMetadata } from "@/components/legal-document"

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props) {
  return getLegalMetadata((await params).locale, "refunds")
}

export default async function RefundsPage({ params }: Props) {
  return <LegalDocument locale={(await params).locale} document="refunds" />
}
