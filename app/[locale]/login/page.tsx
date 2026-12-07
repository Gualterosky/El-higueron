import type { Metadata } from "next"
import { TreePine } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { LoginForm } from "@/components/auth/login-form"
import { isGoogleSignInEnabled } from "@/lib/auth/google-sign-in"
import { getSession } from "@/lib/auth/session"
import { homePathForRole } from "@/lib/auth/roles"
import { redirect } from "next/navigation"

type Props = {
  params: Promise<{ locale: string }>
  /** `error`: Google sent the person back with a problem (section 34). */
  searchParams: Promise<{ error?: string | string[] }>
}

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Meta" })

  return {
    title: t("loginTitle"),
    robots: { index: false, follow: false },
  }
}

export default async function LoginPage({ params, searchParams }: Props) {
  const { locale } = await params
  const { error } = await searchParams
  setRequestLocale(locale)
  const t = await getTranslations("Login")

  const session = await getSession()
  if (session) {
    if (session.user.mustChangePassword) {
      redirect(`/${locale}/cambiar-contrasena`)
    }
    redirect(`/${locale}${homePathForRole(session.user.role)}`)
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-forest px-4">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-forest-light/20 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-forest-light/20 blur-3xl" />
      </div>

      <div className="relative w-full max-w-sm rounded-2xl bg-white/95 shadow-2xl backdrop-blur-sm">
        <div className="flex flex-col items-center gap-3 rounded-t-2xl bg-forest px-8 py-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 ring-2 ring-white/20">
            <TreePine className="h-7 w-7 text-white" />
          </div>
          <div className="text-center">
            <p className="font-brand text-base text-white/80">
              {t("brand")}
            </p>
            <h1 className="font-title mt-0.5 text-2xl text-white">{t("title")}</h1>
          </div>
        </div>

        <div className="px-8 py-8">
          <LoginForm
            googleEnabled={isGoogleSignInEnabled()}
            googleError={typeof error === "string" ? error : undefined}
          />
        </div>
      </div>
    </div>
  )
}
