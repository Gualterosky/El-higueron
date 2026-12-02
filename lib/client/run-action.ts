import { reportClientError } from "@/lib/monitoring/client"

export type ConnectionFailure = { ok: false; error: "connection" }

/**
 * Runs a Server Action from the browser. If the request itself fails (no internet,
 * server down) it answers `{ ok: false, error: "connection" }` so the form can show
 * a message. Without it, the error page replaces everything the person had typed.
 */
export async function runAction<T extends { ok: boolean }>(
  action: () => Promise<T>,
): Promise<T | ConnectionFailure> {
  try {
    return await action()
  } catch (error) {
    reportClientError(error, "action")
    return { ok: false, error: "connection" }
  }
}
