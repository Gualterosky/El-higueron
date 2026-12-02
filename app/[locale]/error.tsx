"use client"

import { useEffect } from "react"
import { reportClientError } from "@/lib/monitoring/client"
import { ErrorNotice } from "@/components/error-notice"

/** Also catches failures in the admin, staff and cuenta layouts. */
export default function LocaleError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    reportClientError(error, "page")
  }, [error])

  return <ErrorNotice onRetry={unstable_retry} />
}
