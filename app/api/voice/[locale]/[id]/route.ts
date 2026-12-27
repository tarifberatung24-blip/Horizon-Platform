import { readFile } from "node:fs/promises"
import path from "node:path"

import { NextResponse } from "next/server"

import { voiceScripts } from "@/lib/voice/guide-scripts"

export const runtime = "nodejs"

const LOCALES = new Set(["bg", "de"])
const AUDIO_ROOT = path.join(process.cwd(), "public", "audio", "guide")

/**
 * Serves one recorded voice explanation (`public/audio/guide/<locale>/<id>.mp3`).
 *
 * The proxy redirects every path without a locale prefix, which includes plain
 * `.mp3` files, so the recordings are streamed from here instead of as static files.
 * The id is checked against the script list, so no other file can be read. A missing
 * recording answers 404 and the player falls back to the browser voice.
 */
export async function GET(_request: Request, context: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await context.params
  if (!LOCALES.has(locale) || !voiceScripts.some((script) => script.id === id)) {
    return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 })
  }
  try {
    const bytes = await readFile(path.join(AUDIO_ROOT, locale, `${id}.mp3`))
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=86400",
      },
    })
  } catch {
    return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 })
  }
}
