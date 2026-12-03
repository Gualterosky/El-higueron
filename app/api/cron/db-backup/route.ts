import { NextResponse, type NextRequest } from "next/server"
import { runAutomaticBackup } from "@/lib/backup/automatic"
import { neonTransaction } from "@/lib/backup/neon"
import { missingBackupEnv, r2BackupStore } from "@/lib/backup/storage"
import { isCronRequest } from "@/lib/cron/authorize"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/** Weekly encrypted copy of the database. It only reads the database. */
export async function GET(request: NextRequest) {
  if (!isCronRequest(request.headers)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  const missing = missingBackupEnv()
  // Not an error: the owner may not have turned the copies on yet.
  if (missing.length > 0) return NextResponse.json({ skipped: "not_configured" })

  try {
    const { rows, deleted } = await runAutomaticBackup({
      run: neonTransaction(process.env.DATABASE_URL ?? ""),
      store: r2BackupStore(),
      passphrase: process.env.BACKUP_PASSPHRASE ?? "",
    })
    return NextResponse.json({ saved: true, rows, deleted })
  } catch (error) {
    console.error("[backup] the automatic copy failed:", error)
    return NextResponse.json({ error: "failed" }, { status: 500 })
  }
}
