import { getClientIp } from "@/lib/rate-limit"
import { parseFlag } from "@/lib/build-mode"
import { hasUnclearDate, type LetterExplanation } from "@/lib/letters/explanation"
import type { PublicLetterPreview } from "@/lib/letters/public-letter-preview"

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

/**
 * What a visitor without an account gets (owner decision, 2026-12-28): who the letter is from and
 * the deadline. The explanation and the reply are made after registration, from the visitor's own
 * file, so this answer must never carry them. Fields are picked one by one on purpose.
 */
export function toPublicLetterPreview(
  explanation: LetterExplanation,
  reading: { text: string; confidence: number; unreadPages: number[] },
): PublicLetterPreview {
  return {
    senderType: explanation.senderType,
    senderName: explanation.senderName,
    deadline: explanation.deadline,
    // A deadline the photo hid must not read as "no deadline".
    deadlineUnclear: !explanation.deadline && hasUnclearDate(reading.text),
    unreadPages: reading.unreadPages.slice(0, 20),
    confidence: Math.min(explanation.confidence, reading.confidence),
  }
}
