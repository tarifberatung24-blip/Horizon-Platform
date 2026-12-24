import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { extractLetterText, LOW_OCR_CONFIDENCE } from "@/lib/letters/letter-text"
import { parseBillText } from "@/lib/horizon/cost-reduction/bill-fields"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])

/**
 * Reads an energy bill in memory (local OCR, nothing stored, nothing sent to an
 * external service) and returns the few fields the energy check form asks for.
 * The form only fills empty fields and the person can change every value.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })

  const rate = checkRateLimit(`cost-bill:user:${user.id}`, { limit: 20, windowMs: 10 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429 })

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ code: "FILE_EMPTY" }, { status: 400 })
  }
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
      fields: parseBillText(result.text),
    })
  } catch {
    return NextResponse.json({ code: "EXTRACTION_FAILED" }, { status: 502 })
  }
}
