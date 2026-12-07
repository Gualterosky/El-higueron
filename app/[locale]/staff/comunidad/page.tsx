import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminCommunityPanel } from "@/components/admin/admin-community-panel"
import { getAllCommunityPosts } from "@/lib/comunidad/post-queries"
import { getAdminRepliesByPosts } from "@/lib/posts/admin-queries"

type Props = {
  params: Promise<{ locale: string }>
}

export default async function StaffComunidadPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["staff", "administrador"])
  const posts = await getAllCommunityPosts()
  // Only the replies of these posts, not every reply of the site.
  const replies = await getAdminRepliesByPosts("comunidad", posts.map((p) => p.id))

  return <AdminCommunityPanel initialPosts={posts} initialReplies={replies} />
}
