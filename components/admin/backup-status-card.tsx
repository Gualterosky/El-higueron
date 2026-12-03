import { DatabaseBackup } from "lucide-react"
import { getLocale, getTranslations } from "next-intl/server"
import type { BackupStatus } from "@/lib/backup/automatic"
import { formatDateTime } from "@/lib/format-date"

/** Automatic copies of the database, above the errors. */
export async function BackupStatusCard({ status }: { status: BackupStatus }) {
  const [t, locale] = await Promise.all([getTranslations("Panel.backups"), getLocale()])
  const bad = status.state !== "ok"

  return (
    <section
      className={`mb-8 flex items-start gap-4 rounded-xl border p-5 ${bad ? "border-orange/40 bg-orange/5" : "border-forest/20 bg-forest/5"}`}
    >
      <DatabaseBackup className="mt-0.5 h-6 w-6 shrink-0 text-forest" aria-hidden="true" />
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-forest">{t("title")}</h2>
        <p className="text-sm">
          {status.state === "ok" || status.state === "late"
            ? t(status.state, { date: formatDateTime(status.lastAt, locale), total: status.total })
            : t(status.state)}
        </p>
      </div>
    </section>
  )
}
