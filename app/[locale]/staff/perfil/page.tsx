import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { ProfilePage } from "@/components/panel/profile-page"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function StaffProfilePage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["staff", "administrador"])

  return <ProfilePage session={session} />
}
