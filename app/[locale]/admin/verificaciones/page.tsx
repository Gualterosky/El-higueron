import { setRequestLocale } from "next-intl/server"
import { PhoneVerificationsPanel } from "@/components/admin/phone-verifications-panel"
import { getPhoneReviews } from "@/lib/auth/phone-review-count"
import { requireRole } from "@/lib/auth/session"

type Props = {
  params: Promise<{ locale: string }>
}

/** Phones that the team checks against the WhatsApp chat (system_architecture.md 35). */
export default async function AdminVerificationsPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["administrador"])
  const reviews = await getPhoneReviews()

  return <PhoneVerificationsPanel {...reviews} currentUserId={session.user.id} />
}
