import { secondLook } from "@/lib/letters/redhead"
import { NextResponse } from "next/server"
import { checkRateLimitDurable } from "@/lib/rate-limit-durable"
import { DocumentValidationError, validateDocument } from "@/lib/documents/validation"
import { extractLetterText } from "@/lib/letters/letter-text"
import { explainLetterWithAi } from "@/lib/letters/explainer-ai"
import { repairLawBookNumerals } from "@/lib/letters/legal-basis"
import { normalizeLetterExplanation, type LetterLocale } from "@/lib/letters/explanation"
import {
  PUBLIC_LETTER_BURST,
  PUBLIC_LETTER_DAILY,
  PUBLIC_LETTER_GLOBAL_DAILY,
  PUBLIC_LETTER_MAX_REQUEST_BYTES,
  publicLetterClientIp,
  publicLetterEnabled,
  toPublicLetterPreview,
} from "@/lib/letters/public-letter"

export const runtime = "nodejs"

const json = (body: Record<string, unknown>, status: number, headers?: Record<string, string>) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } })

/**
 * POST /api/public/letter — sender and deadline of one letter without an account.
 *
 * Nothing is stored: the file is read in memory, the text goes to the letter explainer's
 * provider and only who wrote and the deadline go back. The explanation and the reply need an
 * account and never leave the server here. No database row, no storage object.
 * Closed unless `publicLetterEnabled()` (real letters need the AI provider's signed DPA).
 * The letter text is never logged.
 */
export async function POST(request: Request) {
  if (!publicLetterEnabled()) return json({ code: "PUBLIC_LETTER_DISABLED" }, 503)

  const declared = Number(request.headers.get("content-length") ?? 0)
  if (Number.isFinite(declared) && declared > PUBLIC_LETTER_MAX_REQUEST_BYTES) return json({ code: "FILE_TOO_LARGE" }, 413)

  const ip = publicLetterClientIp(request)
  for (const [key, options] of [
    [`public-letter:burst:${ip}`, PUBLIC_LETTER_BURST],
    [`public-letter:daily:${ip}`, PUBLIC_LETTER_DAILY],
    ["public-letter:global:daily", PUBLIC_LETTER_GLOBAL_DAILY],
  ] as const) {
    const rate = await checkRateLimitDurable(key, options)
    if (!rate.allowed) return json({ code: "LETTER_RATE_LIMITED", retryAfter: rate.retryAfter }, 429, { "Retry-After": String(rate.retryAfter) })
  }

  try {
    const form = await request.formData()
    const file = form.get("file")
    if (!(file instanceof File)) return json({ code: "FILE_EMPTY" }, 400)
    const locale: LetterLocale = form.get("locale") === "de" ? "de" : "bg"
    const metadata = await validateDocument(file)

    let extracted: Awaited<ReturnType<typeof extractLetterText>> = { status: "no_text" }
    try {
      extracted = await extractLetterText(new Uint8Array(await file.arrayBuffer()), metadata.type)
    } catch {
      console.error(JSON.stringify({ source: "public-letter", code: "LETTER_TEXT_EXTRACTION_FAILED" }))
    }
    if (extracted.status === "too_many_pages") return json({ status: "too_many_pages", code: "LETTER_TOO_MANY_PAGES" }, 422)
    if (extracted.status !== "extracted") return json({ status: "no_text", code: "LETTER_TEXT_UNAVAILABLE" }, 422)
    const text = repairLawBookNumerals(extracted.text)

    let explanation
    try {
      const explain = async (correction?: string) => normalizeLetterExplanation(await explainLetterWithAi(text, locale, new Date(), correction), new Date(), text)
      // RedHead returned it: one more try that knows what was wrong.
      explanation = await secondLook(await explain(), explain)
    } catch (error) {
      const code = error instanceof Error && error.message === "AI_PROVIDER_NOT_CONFIGURED" ? "AI_PROVIDER_NOT_CONFIGURED" : "AI_FAILED"
      console.error(JSON.stringify({ source: "public-letter", code }))
      return json({ status: "unavailable", code }, 503)
    }
    if (!explanation) {
      console.error(JSON.stringify({ source: "public-letter", code: "AI_INVALID_ANSWER" }))
      return json({ status: "unavailable", code: "AI_INVALID_ANSWER" }, 503)
    }

    // Only the sender and the deadline leave the server; the rest comes after registration.
    const preview = toPublicLetterPreview(explanation, { text, confidence: extracted.ocrConfidence, unreadPages: extracted.unreadPages ?? [] })
    return json({ status: "ready", preview }, 200)
  } catch (error) {
    if (error instanceof DocumentValidationError) return json({ code: error.code }, 400)
    return json({ status: "unavailable", code: "LETTER_EXPLAIN_FAILED" }, 503)
  }
}
