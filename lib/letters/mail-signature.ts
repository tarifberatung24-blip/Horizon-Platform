/**
 * The one-line origin note at the bottom of mails a user sends through Horizon.
 *
 * Shared by every send path (letter replies, outgoing letters, job applications).
 * It is added to the text the user sees and edits, so it is the user's own choice
 * to send it: deleting the line removes it, and the server never adds it.
 *
 * Wording is deliberately neutral (a statement of origin, like "Gesendet von
 * meinem iPhone"), always German because recipients are German offices and
 * companies, with no offer, claim or call to action. Advertising text in mails
 * to people who did not ask for it risks § 7 UWG, so keep it that way.
 */
import { SITE_URL } from "@/lib/seo/site"

export const HORIZON_SIGNATURE_LINE = "Gesendet über die Plattform HORIZON"

/**
 * The signature block. No "-- " separator, because mail programs fold away what follows it
 * and the line should be seen; the full https address so every mail program makes it a link.
 */
export function horizonSignature(siteUrl: string = SITE_URL): string {
  return `${HORIZON_SIGNATURE_LINE}: ${siteUrl}`
}

export function hasHorizonSignature(body: string): boolean {
  return body.includes(HORIZON_SIGNATURE_LINE)
}

/** Appends the signature once; an existing one is left alone. */
export function withHorizonSignature(body: string, siteUrl?: string): string {
  const text = body.replace(/\s+$/, "")
  if (!text || hasHorizonSignature(text)) return text
  return `${text}\n\n${horizonSignature(siteUrl)}`
}
