"use client"

import { useEffect } from "react"
import { reportClientError } from "@/lib/monitoring/client"

/**
 * Last resort: the root layout itself failed, so there are no translations, styles
 * or menu. Both languages are written here on purpose.
 */
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    reportClientError(error, "global")
  }, [error])

  return (
    <html lang="es">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f7f4ec", color: "#1f2d24" }}>
        <main
          role="alert"
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            padding: 24,
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: 24, margin: 0 }}>No pudimos cargar el sitio</h1>
          <p style={{ margin: 0 }}>Espera unos segundos y vuelve a intentarlo.</p>
          <p lang="en" style={{ margin: 0 }}>
            We couldn&apos;t load the site. Wait a few seconds and try again.
          </p>
          <button
            type="button"
            onClick={unstable_retry}
            style={{
              minHeight: 44,
              padding: "0 20px",
              border: 0,
              borderRadius: 8,
              background: "#2d5a3d",
              color: "#fff",
              fontSize: 16,
              cursor: "pointer",
            }}
          >
            Reintentar / Try again
          </button>
        </main>
      </body>
    </html>
  )
}
