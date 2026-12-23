import * as Sentry from "@sentry/nextjs"
import { sentryBaseOptions } from "@/lib/sentry/scrub"

/**
 * Browser-side error reporting. NEXT_PUBLIC_SENTRY_DSN is inlined at build time
 * (public by design). No session replay and no performance tracing.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN

if (dsn) {
  Sentry.init({
    dsn,
    ...sentryBaseOptions,
    environment: process.env.NODE_ENV,
  })
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
