import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// Synthetic test documents only. Names, numbers and addresses are invented and
// contain no real personal data.

const here = dirname(fileURLToPath(import.meta.url))

const WIN_ANSI = {
  "ä": 0xe4, "ö": 0xf6, "ü": 0xfc, "ß": 0xdf,
  "Ä": 0xc4, "Ö": 0xd6, "Ü": 0xdc,
  "–": 0x96, "€": 0x80,
}

function encodePdfString(value) {
  const bytes = []
  for (const char of value) {
    bytes.push(char in WIN_ANSI ? WIN_ANSI[char] : char.codePointAt(0))
  }
  return bytes
}

function escapePdfString(bytes) {
  const out = []
  for (const byte of bytes) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) out.push(0x5c, byte)
    else out.push(byte)
  }
  return Buffer.from(out)
}

function buildPdf(lines) {
  const contentChunks = [Buffer.from("BT\n/F1 11 Tf\n50 780 Td\n")]
  lines.forEach((line, index) => {
    if (index > 0) contentChunks.push(Buffer.from("0 -16 Td\n"))
    contentChunks.push(Buffer.from("("))
    contentChunks.push(escapePdfString(encodePdfString(line)))
    contentChunks.push(Buffer.from(") Tj\n"))
  })
  contentChunks.push(Buffer.from("ET\n"))
  const content = Buffer.concat(contentChunks)

  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>"),
    Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"),
    Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`), content, Buffer.from("endstream")]),
  ]

  const parts = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")]
  const offsets = [0]
  let position = parts[0].length
  objects.forEach((body, index) => {
    offsets.push(position)
    const objectBuffer = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")])
    parts.push(objectBuffer)
    position += objectBuffer.length
  })
  const xrefOffset = position
  const xrefLines = ["xref", `0 ${objects.length + 1}`, "0000000000 65535 f "]
  for (let index = 1; index < offsets.length; index += 1) {
    xrefLines.push(`${String(offsets[index]).padStart(10, "0")} 00000 n `)
  }
  parts.push(Buffer.from(`${xrefLines.join("\n")}\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`))
  return Buffer.concat(parts)
}

const fixtures = {
  "contract.pdf": [
    "Stadtwerke Test GmbH",
    "Musterallee 12, 10115 Berlin",
    "",
    "Vertrag ueber Stromlieferung - Synthetisches Testdokument",
    "",
    "Anbieter: Stadtwerke Test GmbH",
    "Vertragsnummer: TEST-2026-001",
    "Vertragsinhaber: Max Mustermann",
    "Vertragsbeginn: 01.01.2025",
    "Vertragsende: 31.12.2026",
    "Laufzeit: 24 Monate",
    "Kündigungsfrist: 3 Monate zum Vertragsende",
    "Kündigung bis: 30.09.2026",
    "",
    "Hinweis: Dies ist ein vollständig synthetisches Dokument für automatisierte Tests.",
    "Es enthält keine echten personenbezogenen Daten. Alle Angaben, Namen und Nummern",
    "sind frei erfunden und dienen ausschließlich der Funktionsprüfung des Chat-Workflows.",
  ],
  "official-letter.pdf": [
    "Jobcenter Musterstadt",
    "Bescheid über Bürgergeld - Synthetisches Testdokument",
    "",
    "Aktenzeichen: E2E-2026-4711",
    "Bescheiddatum: 15.01.2026",
    "Frist: 14.02.2026",
    "",
    "Sehr geehrte Damen und Herren,",
    "mit diesem Bescheid werden Ihre Leistungen für den Zeitraum Januar bis Juni 2026 festgesetzt.",
    "Bitte prüfen Sie die Angaben sorgfältig und reichen Sie fehlende Unterlagen innerhalb der",
    "genannten Frist ein. Bei Fragen können Sie sich schriftlich an das Jobcenter wenden.",
    "Rechtsbehelfsbelehrung: Gegen diesen Bescheid können Sie innerhalb eines Monats nach",
    "Bekanntgabe Widerspruch einlegen. Dieses Schreiben ist vollständig synthetisch und enthält",
    "keine echten personenbezogenen Daten.",
  ],
  "schufa.txt.pdf": [
    "SCHUFA Holding AG",
    "Datenkopie nach Art. 15 DSGVO - Synthetisches Testdokument",
    "",
    "Personendaten: Max Mustermann, geboren am 01.01.1990",
    "Anschrift: Musterstraße 12, 10115 Berlin",
    "",
    "Konten und Kredite:",
    "Girokonto bei Beispielbank, eröffnet am 01.03.2021.",
    "Ratenkredit bei Testbank AG, Kreditbetrag 5.000 EUR, laufend.",
    "",
    "Anfragen:",
    "Konditionsanfrage Testbank AG vom 10.02.2025.",
    "Bonitätsprüfung Beispiel Versand GmbH vom 15.03.2025.",
    "",
    "Negativmerkmale: keine Einträge vorhanden.",
    "Insolvenz: keine Einträge vorhanden.",
    "",
    "Hinweis: Alle Daten in diesem Dokument sind synthetisch und frei erfunden.",
    "Das Dokument dient ausschließlich automatisierten Tests und enthält keine echten",
    "personenbezogenen Informationen.",
  ],
}

mkdirSync(here, { recursive: true })
for (const [name, lines] of Object.entries(fixtures)) {
  const target = join(here, name)
  writeFileSync(target, buildPdf(lines))
  console.log(`wrote ${name} (${lines.join(" ").length} text chars)`)
}
