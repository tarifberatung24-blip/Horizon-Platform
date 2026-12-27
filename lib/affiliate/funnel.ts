import type { FillProduct } from "./fill-card"

/**
 * Anonymous funnel events for the partner calculators: scan -> copy -> widget
 * load. No identifiers, no document content, no cookies. The server writes one
 * structured log line per event; the partner click itself is already stored by
 * `/go/<offer>` (`affiliate_click_events`).
 */
export const FUNNEL_EVENTS = ["scan_done", "scan_empty", "copy", "copy_all", "widget_load", "chat_card_shown"] as const
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number]

export type FunnelPayload = { event: FunnelEvent; product: FillProduct; locale: "bg" | "de" | null }

const PRODUCTS: readonly string[] = ["kfz", "strom", "gas"]

/** Validates an untrusted body. Anything that is not exactly an allowed event is rejected. */
export function parseFunnelPayload(body: unknown): FunnelPayload | null {
  if (!body || typeof body !== "object") return null
  const { event, product, locale } = body as Record<string, unknown>
  if (typeof event !== "string" || !(FUNNEL_EVENTS as readonly string[]).includes(event)) return null
  if (typeof product !== "string" || !PRODUCTS.includes(product)) return null
  return {
    event: event as FunnelEvent,
    product: product as FillProduct,
    locale: locale === "bg" || locale === "de" ? locale : null,
  }
}

/** Fire-and-forget from the browser; never throws and never blocks the UI. */
export function trackFunnel(event: FunnelEvent, product: FillProduct, locale?: "bg" | "de"): void {
  try {
    const body = JSON.stringify({ event, product, locale })
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/affiliate/funnel", new Blob([body], { type: "application/json" }))
      return
    }
    void fetch("/api/affiliate/funnel", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined)
  } catch {
    // Measurement must never affect the customer.
  }
}
