/**
 * The answering address of a case: `a-<case>-<signature>@<inbound domain>`.
 *
 * A letter sent from the person's Gmail carries it as Reply-To, so the office's answer
 * reaches Horizon without Horizon ever reading the person's mailbox. The signature means
 * nobody can write into a case by guessing its id. No table: the address says which case.
 *
 * Off until all three settings are there: without them nothing changes.
 */
import { createHmac, timingSafeEqual } from "node:crypto"

export type InboundConfig = { domain: string; secret: string; apiKey: string }

export function inboundConfig(env: Readonly<Record<string, string | undefined>> = process.env): InboundConfig | null {
  const domain = env.HORIZON_INBOUND_DOMAIN?.trim().toLowerCase() ?? ""
  const secret = env.HORIZON_INBOUND_SECRET?.trim() ?? ""
  const apiKey = env.BREVO_API_KEY?.trim() ?? ""
  return domain && secret.length >= 24 && apiKey ? { domain, secret, apiKey } : null
}

const sign = (secret: string, purpose: string) => createHmac("sha256", secret).update(purpose).digest("hex")

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export function replyAddress(caseId: string, { domain, secret }: InboundConfig): string {
  const id = caseId.toLowerCase().replaceAll("-", "")
  return `a-${id}-${sign(secret, `case:${id}`).slice(0, 16)}@${domain}`
}

/** The case an address belongs to, or null when it is not one we gave out. */
export function caseOfAddress(address: string, { domain, secret }: InboundConfig): string | null {
  const found = /^a-([0-9a-f]{32})-([0-9a-f]{16})@(.+)$/.exec(address.trim().toLowerCase())
  if (!found || found[3] !== domain || !same(found[2], sign(secret, `case:${found[1]}`).slice(0, 16))) return null
  const id = found[1]
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`
}

/** The key the mail provider puts on the webhook address. */
export const webhookKey = ({ secret }: InboundConfig) => sign(secret, "webhook")

export const isWebhookKey = (key: string, config: InboundConfig) => same(key, webhookKey(config))
