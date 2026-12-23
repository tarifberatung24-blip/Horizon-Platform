"use client"

import * as Sentry from "@sentry/nextjs"
import { useEffect } from "react"

/** Last-resort boundary: reports the render error (scrubbed) and offers a retry. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="de">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem", textAlign: "center" }}>
        <h1 style={{ fontSize: "1.25rem", fontWeight: 600 }}>Etwas ist schiefgelaufen / Нещо се обърка</h1>
        <button
          type="button"
          onClick={() => reset()}
          style={{ marginTop: "1rem", minHeight: "2.75rem", padding: "0 1.25rem", borderRadius: "9999px", border: "1px solid #111", background: "#111", color: "#fff" }}
        >
          Erneut versuchen / Опитай пак
        </button>
      </body>
    </html>
  )
}
