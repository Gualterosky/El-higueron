import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { ProfilePanel } from "@/components/panel/profile-panel"
import { getMyProfile } from "@/lib/cuenta/queries"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function StaffProfilePage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["staff", "administrador"])
  const profile = await getMyProfile(session.user)

  return <ProfilePanel profile={profile} />
}
