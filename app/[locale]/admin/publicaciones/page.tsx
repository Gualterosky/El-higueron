import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminPostsPanel } from "@/components/admin/admin-posts-panel"
import { getAdminPostTabCounts, getAdminPostsPage } from "@/lib/posts/admin-queries"
import { parseAdminPostTab, parseCategoryFilter } from "@/lib/posts/admin-tabs"
import { parsePage } from "@/lib/pagination"

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ tab?: string; category?: string; page?: string }>
}

export default async function AdminPostsPage({ params, searchParams }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const query = await searchParams
  const tab = parseAdminPostTab(query.tab)
  const [tabCounts, data] = await Promise.all([
    getAdminPostTabCounts(),
    getAdminPostsPage({
      tab,
      category: parseCategoryFilter(query.category),
      page: parsePage(query.page),
    }),
  ])

  return <AdminPostsPanel tabCounts={tabCounts} data={data} />
}
