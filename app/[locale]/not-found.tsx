import { getTranslations } from "next-intl/server"
import { Button } from "@/components/ui/button"
import { Link } from "@/i18n/navigation"

export default async function NotFound() {
  const t = await getTranslations("NotFoundPage")

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 pt-20 text-center">
      <h1 className="text-2xl font-semibold text-forest">{t("title")}</h1>
      <p className="max-w-md text-muted-foreground">{t("body")}</p>
      <Button asChild className="bg-forest text-white hover:bg-forest/90">
        <Link href="/">{t("home")}</Link>
      </Button>
    </div>
  )
}
