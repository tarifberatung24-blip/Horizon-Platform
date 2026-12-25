import { it, vi } from "vitest"
import { appendFileSync } from "node:fs"
vi.mock("server-only", () => ({}))
vi.mock("@/lib/horizon/ai-connect/provider-store", () => ({ listCustomProviders: async () => [], listRemovedProviderIds: async () => [] }))
const real = globalThis.fetch
const log = (x: unknown) => appendFileSync(process.env.OVH_OUT!, JSON.stringify(x) + "\n")
vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
  const t = Date.now(); const res = await real(url, init)
  const stream = String(init.body).includes('"stream":true')
  if (stream) { log({ http: res.status, host: new URL(url).host, stream, headersSec: (Date.now() - t) / 1000 }); return res }
  const body = await res.text(); let u: any = {}
  try { const j = JSON.parse(body); u = { in: j.usage?.prompt_tokens, out: j.usage?.completion_tokens, finish: j.choices?.[0]?.finish_reason, raw: String(j.choices?.[0]?.message?.content).slice(0, 2500) } } catch {}
  log({ http: res.status, host: new URL(url).host, sec: (Date.now() - t) / 1000, u })
  return new Response(body, { status: res.status })
})
process.env.HORIZON_BUILD_MODE = "on"
const safe = async (label: string, run: () => Promise<unknown>) => { try { log({ [label]: await run() }) } catch (e: any) { log({ [label]: "FAILED", error: e.message, attempts: e.attempts }) } }
it("documents", async () => {
  const { analyzeBescheidInEu } = await import("@/lib/home-office/cerebras-provider")
  for (const t of [
    "Finanzamt Musterstadt\nSteuernummer 040/123/45678\nDatum: 03.12.2026\nBescheid für 2025 über Einkommensteuer\nFestgesetzt werden 412,00 EUR. Bitte zahlen Sie den Betrag bis zum 07.01.2027. Gegen diesen Bescheid können Sie innerhalb eines Monats nach Bekanntgabe Einspruch einlegen.",
    "Jobcenter Beispielkreis\nDatum: 10.12.2026\nBG-Nummer: 55555BG0001234\nAufforderung zur Mitwirkung\nBitte reichen Sie bis zum 05.01.2027 Ihre Kontoauszüge der letzten drei Monate und den Arbeitsvertrag ein. Wenn Sie nicht mitwirken, können die Leistungen ganz oder teilweise versagt werden (§ 66 SGB I).",
    "Familienkasse Musterland\nKindergeldnummer 123FK456789\nSehr geehrte Frau Beispiel, wir haben Ihren Antrag auf Kindergeld erhalten. Die Bearbeitung dauert etwa sechs Wochen. Sie müssen derzeit nichts unternehmen.",
  ]) await safe("document", () => analyzeBescheidInEu(t))
}, 300_000)
it("contracts", async () => {
  const { extractContractInEu } = await import("@/lib/contracts/extraction")
  for (const t of [
    "Muster Strom GmbH\nIhr Stromliefervertrag\nVertragsnummer: MS-998877\nTarif: Fix 12\nMonatlicher Abschlag: 86,00 EUR\nVertragsbeginn: 01.03.2026\nErstlaufzeit: 12 Monate, bis 28.02.2027\nKündigungsfrist: ein Monat zum Ende der Laufzeit.",
    "Beispiel Mobil AG\nMobilfunkvertrag Smart M\nKundennummer 4455667\nGrundpreis 19,99 EUR pro Monat. Der Vertrag beginnt am 15.05.2026 und hat eine Mindestlaufzeit von 24 Monaten. Danach ist er monatlich kündbar.",
    "Fitness Beispielstadt\nMitgliedschaft\nBeitrag 29,90 EUR\nWeitere Angaben siehe Rückseite.",
  ]) await safe("contract", () => extractContractInEu(t))
}, 300_000)
it("case assistant", async () => {
  const { streamHorizonAssistant } = await import("@/lib/horizon/ai-connect/runtime")
  const { buildCaseAssistantSystemPrompt } = await import("@/lib/horizon/ai/prompt")
  const system = buildCaseAssistantSystemPrompt({ caseId: "c", title: "Парното не работи", documentIds: [], conversationLocale: "bg" } as any)
  for (const messages of [
    [{ role: "user", content: "Какво да направя, ако хазяинът не поправи парното?" }],
    [{ role: "user", content: "Обясни ми накратко какво е Widerspruch." }],
    [{ role: "user", content: "Имам писмо от Jobcenter." }, { role: "assistant", content: "Какво искат от вас?" }, { role: "user", content: "Искат фишове за заплата. Какво да приготвя?" }],
  ] as any) await safe("assistant", async () => {
    const t = Date.now(); const r = await streamHorizonAssistant({ system, messages, signal: AbortSignal.timeout(90_000) })
    let first = 0; let text = ""; const d = new TextDecoder(); const reader = r.stream.getReader()
    for (;;) { const { done, value } = await reader.read(); if (done) break; if (!first) first = Date.now() - t; text += d.decode(value, { stream: true }) }
    return { provider: r.provider, firstWordSec: first / 1000, totalSec: (Date.now() - t) / 1000, text }
  })
}, 300_000)
