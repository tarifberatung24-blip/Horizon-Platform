import { NextResponse } from "next/server"
import { inboundConfig, isWebhookKey } from "@/lib/horizon/inbound/address"
import { inboundSchema, receiveMail } from "@/lib/horizon/inbound/receive"
import { createInboundDeps } from "@/lib/horizon/inbound/server"

export const runtime = "nodejs"

const json = (body: Record<string, unknown>, status: number) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })

/**
 * POST /api/inbound/email — the mail provider hands over answers sent to a case's address.
 * Two gates: the key on the webhook address (the provider), and the signed recipient
 * address (the case). Mail text and addresses are never logged.
 */
export async function POST(request: Request) {
  const config = inboundConfig()
  if (!config) return json({ code: "NOT_FOUND" }, 404)
  const key = new URL(request.url).searchParams.get("key") ?? request.headers.get("authorization")?.replace(/^Bearer /, "") ?? ""
  if (!isWebhookKey(key, config)) return json({ code: "NOT_FOUND" }, 404)
  const body = inboundSchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return json({ code: "INBOUND_INVALID" }, 400)
  const deps = createInboundDeps(config)
  if (!deps) return json({ code: "INBOUND_UNAVAILABLE" }, 503)
  try {
    const results: string[] = []
    for (const item of body.data.items) results.push(await receiveMail(item, config, deps))
    return json({ results }, 200)
  } catch (error) {
    console.error(JSON.stringify({ source: "inbound-email", code: error instanceof Error ? error.message.slice(0, 60) : "unknown" }))
    return json({ code: "INBOUND_FAILED" }, 500)
  }
}
