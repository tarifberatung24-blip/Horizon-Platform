import "server-only"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import fontkit from "@pdf-lib/fontkit"
import { PDFDocument, rgb, type PDFFont } from "pdf-lib"

/** The longest pasted letter turned into a PDF (about ten pages). */
export const MAX_TEXT_TO_PDF_CHARS = 20_000

const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 56
const SIZE = 11
const LINE = 15

function wrap(line: string, font: PDFFont, maxWidth: number): string[] {
  const words = line.split(/\s+/).filter(Boolean)
  const out: string[] = []
  let current = ""
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(candidate, SIZE) <= maxWidth) {
      current = candidate
      continue
    }
    if (current) out.push(current)
    // A single very long word is cut so that it never runs off the page.
    let rest = word
    while (font.widthOfTextAtSize(rest, SIZE) > maxWidth) {
      let cut = rest.length - 1
      while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), SIZE) > maxWidth) cut -= 1
      out.push(rest.slice(0, cut))
      rest = rest.slice(cut)
    }
    current = rest
  }
  if (current) out.push(current)
  return out.length ? out : [""]
}

/**
 * Puts pasted letter text into a plain PDF with a real text layer, so a long pasted letter goes
 * through the same reading and explanation path as an uploaded PDF. The PDF is never stored here.
 */
export async function textToPdf(text: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const font = await pdf.embedFont(await readFile(join(process.cwd(), "public/fonts/NotoSans-Variable.ttf")), { subset: true })
  const maxWidth = PAGE.width - MARGIN * 2
  const lines = text.slice(0, MAX_TEXT_TO_PDF_CHARS).replace(/\r/g, "").split("\n").flatMap((line) => wrap(line, font, maxWidth))

  let page = pdf.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - MARGIN
  for (const line of lines) {
    if (y < MARGIN) {
      page = pdf.addPage([PAGE.width, PAGE.height])
      y = PAGE.height - MARGIN
    }
    if (line) page.drawText(line, { x: MARGIN, y, size: SIZE, font, color: rgb(0, 0, 0) })
    y -= LINE
  }
  return pdf.save()
}
