import { setRequestLocale } from "next-intl/server"
import { muroFont } from "@/lib/fonts/muro"
import { assertSectionVisible } from "@/lib/site-settings"

type Props = {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

export default async function MuroLayout({ children, params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("muro", locale)
  return <div className={`zone-type contents ${muroFont.variable}`}>{children}</div>
}
