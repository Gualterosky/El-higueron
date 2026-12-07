import { ProfilePanel } from "@/components/panel/profile-panel"
import { SecurityPanel } from "@/components/panel/security-panel"
import { auth } from "@/lib/auth"
import { listOpenSessions } from "@/lib/auth/sessions"
import type { AppSession } from "@/lib/auth/session"
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/auth/two-factor"
import { canUseTwoFactor, isTwoFactorRequired } from "@/lib/auth/two-factor-policy"
import { getMyProfile } from "@/lib/cuenta/queries"
import { db } from "@/lib/db"

/** "My profile" of /admin, /staff and /cuenta. The page checks the role. */
export async function ProfilePage({ session }: { session: AppSession }) {
  const { role } = session.user
  const [profile, sessions, twoFactor] = await Promise.all([
    getMyProfile(session.user),
    listOpenSessions({ db }, { userId: session.user.id, currentId: session.session.id }),
    canUseTwoFactor(role)
      ? getTwoFactorStatus({ auth, db }, session.user.id).catch((error: unknown): TwoFactorStatus => {
          console.error("[auth] getTwoFactorStatus failed:", error)
          return { enabled: session.user.twoFactorEnabled, backupCodesLeft: null }
        })
      : null,
  ])

  return (
    <>
      <ProfilePanel profile={profile} />
      <SecurityPanel
        sessions={sessions}
        twoFactor={twoFactor ? { ...twoFactor, required: isTwoFactorRequired(role) } : null}
      />
    </>
  )
}
