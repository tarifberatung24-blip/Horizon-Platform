import * as Sentry from "@sentry/nextjs"

/**
 * Reports a failed Gmail connection to Sentry as a short fixed code, so a
 * failure can be told apart without server logs. Only the stage and a code
 * built from letters, digits and `_:-` are sent: never a token, an address or
 * the request. No-op while Sentry is off (no SENTRY_DSN).
 */
export function reportGoogleOAuthFailure(stage: string, detail: string): void {
  const code = detail.replace(/[^A-Za-z0-9_:-]/g, "").slice(0, 60) || "unknown"
  try {
    Sentry.captureMessage(`google-oauth ${stage}: ${code}`, { level: "warning", tags: { feature: "google-oauth", stage, code } })
  } catch {
    // Reporting must never break the connect flow.
  }
}
