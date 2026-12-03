import { ProfilePanel } from "@/components/panel/profile-panel"
import { SecurityPanel } from "@/components/panel/security-panel"
import { listOpenSessions } from "@/lib/auth/sessions"
import type { AppSession } from "@/lib/auth/session"
import { getMyProfile } from "@/lib/cuenta/queries"
import { db } from "@/lib/db"

/** "My profile" of /admin, /staff and /cuenta. The page checks the role. */
export async function ProfilePage({ session }: { session: AppSession }) {
  const [profile, sessions] = await Promise.all([
    getMyProfile(session.user),
    listOpenSessions({ db }, { userId: session.user.id, currentId: session.session.id }),
  ])

  return (
    <>
      <ProfilePanel profile={profile} />
      <SecurityPanel sessions={sessions} />
    </>
  )
}
