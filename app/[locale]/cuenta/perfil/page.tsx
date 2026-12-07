import { setRequestLocale } from "next-intl/server"
import { hasActiveBooking } from "@/lib/auth/close-account"
import { accountHasPassword } from "@/lib/auth/password-status"
import { requireRole } from "@/lib/auth/session"
import { CloseAccountSection } from "@/components/cuenta/close-account-section"
import { ProfilePage } from "@/components/panel/profile-page"
import { db } from "@/lib/db"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function CuentaPerfilPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await requireRole(locale, ["visitante"])

  const [activeBooking, hasPassword] = await Promise.all([
    hasActiveBooking({ db }, session.user.id).catch((error: unknown) => {
      // closeMyAccount checks it again and is the one that decides.
      console.error("[auth] hasActiveBooking failed:", error)
      return false
    }),
    accountHasPassword(session.user.id),
  ])

  return (
    <>
      <ProfilePage session={session} hasPassword={hasPassword} />
      <CloseAccountSection activeBooking={activeBooking} hasPassword={hasPassword} />
    </>
  )
}
