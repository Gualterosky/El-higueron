import { setRequestLocale } from "next-intl/server"
import { assertSectionVisible } from "@/lib/site-settings"

type Props = {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

/** Hiding "boulder" must also hide every /boulder/BLDRxx page (same as muro). */
export default async function BoulderLayout({ children, params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await assertSectionVisible("boulder", locale)
  return children
}
