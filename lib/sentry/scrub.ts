import type { ErrorEvent, EventHint } from "@sentry/nextjs"

/**
 * Privacy filter for everything that leaves for Sentry. HORIZON handles private
 * letters, so an error report may carry only the error type, the code location
 * and the route. Request bodies, cookies, headers, user data, query strings and
 * free-form extras are removed; emails, phone numbers, IBANs and long digit runs
 * inside messages are masked and messages are shortened.
 */
const MAX_MESSAGE = 200

const MASKS: Array<[RegExp, string]> = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]"],
  [/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/g, "[iban]"],
  [/\+?\d[\d\s/().-]{7,}\d/g, "[number]"],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, "[token]"],
]

export function maskText(value: string): string {
  let out = value
  for (const [pattern, replacement] of MASKS) out = out.replace(pattern, replacement)
  return out.length > MAX_MESSAGE ? `${out.slice(0, MAX_MESSAGE)}…` : out
}

function stripQuery(url: string): string {
  const cut = url.search(/[?#]/)
  return cut === -1 ? url : url.slice(0, cut)
}

export function scrubEvent<T extends ErrorEvent>(event: T, _hint?: EventHint): T {
  delete event.user
  delete event.extra
  delete event.server_name

  if (event.request) {
    const { url, method } = event.request
    event.request = { ...(url ? { url: stripQuery(url) } : {}), ...(method ? { method } : {}) }
  }

  if (event.message) event.message = maskText(event.message)
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = maskText(exception.value)
    // Source lines and local variables can hold literals or user data; keep only the location.
    for (const frame of exception.stacktrace?.frames ?? []) {
      delete frame.pre_context
      delete frame.context_line
      delete frame.post_context
      delete frame.vars
    }
  }

  if (event.contexts) {
    const { trace, runtime, browser, os } = event.contexts
    event.contexts = { ...(trace ? { trace } : {}), ...(runtime ? { runtime } : {}), ...(browser ? { browser } : {}), ...(os ? { os } : {}) }
  }

  event.breadcrumbs = (event.breadcrumbs ?? [])
    .filter((crumb) => crumb.category !== "console" && crumb.category !== "ui.input")
    .map((crumb) => {
      const data = crumb.data && typeof crumb.data.url === "string" ? { url: stripQuery(crumb.data.url) } : undefined
      return { ...crumb, message: crumb.message ? maskText(crumb.message) : crumb.message, data }
    })

  return event
}

export const sentryBaseOptions = {
  sendDefaultPii: false,
  tracesSampleRate: 0,
  sampleRate: 1,
  maxBreadcrumbs: 20,
  beforeSend: scrubEvent,
} as const
