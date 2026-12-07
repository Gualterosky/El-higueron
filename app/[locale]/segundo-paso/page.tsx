import type { Metadata } from "next"
import { ShieldCheck } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { RequiredTwoFactorSetup } from "@/components/auth/required-two-factor-setup"
import { requireTwoFactorSetup } from "@/lib/auth/session"

type Props = {
  params: Promise<{ locale: string }>
}

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Meta" })

  return {
    title: t("twoFactorTitle"),
    robots: { index: false, follow: false },
  }
}

/** Administrators without the second step land here and cannot leave until it is on (section 33). */
export default async function TwoFactorSetupPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  await requireTwoFactorSetup(locale)
  const t = await getTranslations("TwoFactor.page")

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-forest px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-forest-light/20 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-forest-light/20 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md rounded-2xl bg-white/95 shadow-2xl backdrop-blur-sm">
        <div className="flex flex-col items-center gap-3 rounded-t-2xl bg-forest px-8 py-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 ring-2 ring-white/20">
            <ShieldCheck className="h-7 w-7 text-white" aria-hidden="true" />
          </div>
          <div className="text-center">
            <p className="font-brand text-base text-white/80">{t("brand")}</p>
            <h1 className="font-title mt-0.5 text-2xl text-white">{t("title")}</h1>
          </div>
        </div>

        <div className="space-y-5 px-8 py-8">
          <p className="text-sm text-muted-foreground">{t("why")}</p>
          <RequiredTwoFactorSetup />
        </div>
      </div>
    </div>
  )
}
