import { setRequestLocale } from "next-intl/server"
import { requireRole } from "@/lib/auth/session"
import { AdminChatPanel } from "@/components/admin/admin-chat-panel"
import { getChatSessionsPage } from "@/lib/chat/chat-queries"
import { parsePage } from "@/lib/pagination"

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ page?: string }>
}

export default async function AdminChatbotPage({ params, searchParams }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireRole(locale, ["administrador"])
  const { page } = await searchParams
  const data = await getChatSessionsPage(parsePage(page))

  return <AdminChatPanel data={data} />
}
