import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { checkRateLimit, getRequestKey } from "@/lib/rate-limit"
import { extractLetterText, LOW_OCR_CONFIDENCE } from "@/lib/letters/letter-text"
import { parseFormText, type FormKind } from "@/lib/horizon/forms/form-fields"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])

/**
 * Reads a document for the Kindergeld or tax wizard in memory (local OCR,
 * nothing stored, nothing sent to an external service) and returns the answers
 * it could find. The wizard only fills empty answers and shows every value so
 * the person can change it.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  // The Kindergeld wizard is public, so a visitor may read a document too, with a tighter limit.
  const rate = checkRateLimit(user ? `form-doc:user:${user.id}` : getRequestKey(request, "form-doc:ip"), {
    limit: user ? 20 : 6,
    windowMs: 10 * 60_000,
  })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429 })

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ code: "FILE_EMPTY" }, { status: 400 })
  }
  const kind = form.get("kind")
  if (kind !== "kindergeld" && kind !== "steuer") return NextResponse.json({ code: "INVALID_KIND" }, { status: 400 })
  const file = form.get("file")
  if (!(file instanceof File)) return NextResponse.json({ code: "FILE_EMPTY" }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ code: "FILE_TOO_LARGE" }, { status: 413 })
  if (!ALLOWED_TYPES.has(file.type)) return NextResponse.json({ code: "FILE_TYPE_UNSUPPORTED" }, { status: 415 })

  try {
    const result = await extractLetterText(new Uint8Array(await file.arrayBuffer()), file.type)
    if (result.status !== "extracted") return NextResponse.json({ status: "unreadable" })
    return NextResponse.json({
      status: "ok",
      lowConfidence: result.ocrConfidence < LOW_OCR_CONFIDENCE,
      fields: parseFormText(kind as FormKind, result.text),
    })
  } catch {
    return NextResponse.json({ code: "EXTRACTION_FAILED" }, { status: 502 })
  }
}
