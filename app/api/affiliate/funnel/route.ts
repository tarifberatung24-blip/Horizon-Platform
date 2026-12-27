import { NextResponse } from "next/server"
import { parseFunnelPayload } from "@/lib/affiliate/funnel"
import { checkRateLimit, getRequestKey } from "@/lib/rate-limit"

export const runtime = "nodejs"

/**
 * Anonymous funnel beacon for the partner calculators. Stores nothing: it writes
 * one structured log line with the event, product and locale. No cookies, no
 * IP address and no document data are logged.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(getRequestKey(request, "affiliate-funnel"), { limit: 60, windowMs: 10 * 60_000 })
  if (!rate.allowed) return new NextResponse(null, { status: 429, headers: { "Retry-After": String(rate.retryAfter) } })

  const payload = parseFunnelPayload(await request.json().catch(() => null))
  if (!payload) return new NextResponse(null, { status: 400 })

  console.info(JSON.stringify({ event: "affiliate_funnel", step: payload.event, product: payload.product, locale: payload.locale }))
  return new NextResponse(null, { status: 204 })
}
