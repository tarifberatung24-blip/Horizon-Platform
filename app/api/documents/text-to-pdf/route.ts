import { NextResponse } from "next/server"
import { z } from "zod"

import { createClient } from "@/lib/supabase/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { MAX_TEXT_TO_PDF_CHARS, textToPdf } from "@/lib/letters/text-to-pdf"

export const runtime = "nodejs"

const bodySchema = z.object({ text: z.string().trim().min(1).max(MAX_TEXT_TO_PDF_CHARS) }).strict()

/**
 * POST /api/documents/text-to-pdf — turns a long pasted letter into a PDF that the chat then
 * uploads like any other letter file. Needs a signed-in user. Nothing is stored here and the
 * text is never logged.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 })

  const rate = checkRateLimit(`documents:text-to-pdf:${user.id}`, { limit: 20, windowMs: 60 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED", retryAfter: rate.retryAfter }, { status: 429 })

  try {
    const bytes = await textToPdf(parsed.data.text)
    return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ code: "PDF_FAILED" }, { status: 500 })
  }
}
