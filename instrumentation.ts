import * as Sentry from "@sentry/nextjs"
import { sentryBaseOptions } from "@/lib/sentry/scrub"

/**
 * Server-side error reporting. Inactive until the SENTRY_DSN secret is set
 * (`fly secrets set SENTRY_DSN=...`), so a missing key never breaks the app.
 */
export function register() {
  const dsn = process.env.SENTRY_DSN
  if (!dsn) return
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      dsn,
      ...sentryBaseOptions,
      environment: process.env.NODE_ENV,
      release: process.env.GIT_SHA || undefined,
    })
  }
}

export const onRequestError = Sentry.captureRequestError
