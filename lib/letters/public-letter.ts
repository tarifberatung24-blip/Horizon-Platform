import { getClientIp } from "@/lib/rate-limit"
import { parseFlag } from "@/lib/build-mode"
import { readStoredLetterExplanation, type StoredLetterExplanation } from "@/lib/letters/explanation"

/**
 * The public "upload a letter without an account" version of the letter explainer.
 *
 * Real letters hold personal data and go to the AI provider, which needs a signed
 * data-processing agreement first. So this is OFF in production until the owner
 * sets `HORIZON_PUBLIC_LETTER=on` on purpose. Unlike the other privacy gates it does
 * NOT open through `HORIZON_BUILD_MODE` (production runs with build mode on):
 *  - `on` / `off` decides explicitly;
 *  - unset: open outside production (development, tests, previews), closed in production.
 */
export function publicLetterEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  const explicit = parseFlag(env.HORIZON_PUBLIC_LETTER)
  if (explicit !== undefined) return explicit
  return (env.NODE_ENV ?? "").trim().toLowerCase() !== "production"
}

/** Per visitor address: a few letters in a row and a small daily ceiling. */
export const PUBLIC_LETTER_BURST = { limit: 3, windowMs: 10 * 60_000 }
export const PUBLIC_LETTER_DAILY = { limit: 8, windowMs: 24 * 60 * 60_000 }
/** All anonymous visitors together: caps the AI cost even if addresses are forged. */
export const PUBLIC_LETTER_GLOBAL_DAILY = { limit: 300, windowMs: 24 * 60 * 60_000 }
/** A clearly oversized form is refused before it is read into memory. */
export const PUBLIC_LETTER_MAX_REQUEST_BYTES = 11 * 1024 * 1024

/** Fly sets `Fly-Client-IP` itself; otherwise the shared limiter's resolution applies. */
export function publicLetterClientIp(request: Request): string {
  return request.headers.get("fly-client-ip")?.trim() || getClientIp(request)
}

export const PUBLIC_LETTER_CLAIM_MAX_BYTES = 40_000

/**
 * A claim body from a signed-in visitor: the explanation shown to them earlier. It only ever lands
 * in their own household, and anything that is not a current explanation is refused.
 */
export function parsePublicLetterClaim(raw: unknown, serialized: string): StoredLetterExplanation | null {
  if (serialized.length > PUBLIC_LETTER_CLAIM_MAX_BYTES) return null
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const stored = readStoredLetterExplanation((raw as { result?: unknown }).result)
  if (!stored) return null
  const e = stored.explanation
  const strings = [e.senderName, e.subject, e.meaning, e.consequences, e.legalBasis, e.deadlineEvidence, ...e.options, ...e.nextSteps]
  if (!strings.every((value) => typeof value === "string" && value.length <= 4_000)) return null
  if (e.options.length > 10 || e.nextSteps.length > 10) return null
  // Never keep a reply draft or the raw text from a client-supplied body.
  return { ...stored, provider: "public", explanation: { ...e, replyDraftDe: null } }
}
