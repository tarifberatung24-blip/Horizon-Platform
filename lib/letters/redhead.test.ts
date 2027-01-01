import { describe, expect, it } from "vitest"
import { checkedStream, checkLetter, letterStamp, secondLook } from "./redhead"

const today = new Date("2027-01-02T08:00:00Z")
const inkasso = "Forderung 1.234,56 € aus Vertrag. Zahlen Sie bis zum 15.01.2027."
const jobcenter = "Bitte reichen Sie die Unterlagen bis 8. Januar 2027 ein. Der Regelbedarf beträgt 563 Euro."
const strom = "Abschlag ab Februar: EUR 89,00 monatlich. Nachzahlung 210,40 EUR, fällig am 01.02.27."

describe("RedHead on letters", () => {
  it.each([
    [inkasso, ["Платете 1234,56 евро до 15.01.2027."], ["Bis 2027-01-15 zahlen.", "Berlin, 02.01.2027"]],
    [jobcenter, ["Изпрати документите до 08.01.2027. Сумата е 563 €."], ["bis zum 8. Januar 2027"]],
    [strom, ["Доплащане 210,40 €, вноска 89 евро, срок 01.02.2027."], ["89,00 EUR"]],
  ])("passes what the letter says (%#)", (letter, bg, de) => {
    expect(checkLetter([...bg, ...de], letter, today)).toEqual({ status: "passed", notes: [] })
  })

  it.each([
    [inkasso, "Платете 1243,56 евро.", { kind: "amount", value: "1243,56 евро" }],
    [jobcenter, "Изпрати до 18.01.2027.", { kind: "date", value: "18.01.2027" }],
    [strom, "Доплащане 240 €.", { kind: "amount", value: "240 €" }],
  ])("returns a wrong amount or deadline (%#)", (letter, text, note) => {
    expect(checkLetter([text], letter, today)).toEqual({ status: "returned", notes: [note] })
  })

  it("says in the reader's language what to look up, and nothing when unchecked", () => {
    expect(letterStamp(checkLetter(["240 €"], strom, today), "bg")).toBe("⛑️ Върнато с бележки. Провери в писмото: сума 240 €.")
    expect(letterStamp(undefined, "bg")).toBe("")
  })
})

describe("learning from the check", () => {
  const checked = (text: string) => ({ text, check: checkLetter([text], strom, today) })

  it("asks once more, naming what was wrong, and keeps the better answer", async () => {
    const seen: string[] = []
    const better = await secondLook(checked("Доплащане 240 €."), async (correction) => { seen.push(correction); return checked("Доплащане 210,40 €.") })
    expect(better.text).toBe("Доплащане 210,40 €.")
    expect(seen).toEqual([expect.stringContaining("not in the letter: 240 €")])
  })

  it("asks nothing after a clean check and keeps the first when the second is no better", async () => {
    const clean = checked("89 евро")
    expect(await secondLook(clean, async () => { throw new Error("not called") })).toBe(clean)
    const first = checked("240 €")
    expect(await secondLook(first, async () => checked("250 €"))).toBe(first)
    expect(await secondLook(first, async () => { throw new Error("provider down") })).toBe(first)
  })

  it.each([
    ["Платете 89 евро до 01.02.2027.", ""],
    ["Платете 99 евро.", "\n\n⛑️ Провери, не е от твоите документи: 99 евро."],
    ["Срокът е 03.03.2027.", "\n\n⛑️ Провери, не е от твоите документи: 03.03.2027."],
  ])("notes an invented value under a chat answer: %s", async (answer, note) => {
    const bytes = new TextEncoder().encode(answer)
    const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(bytes.slice(0, 3)); controller.enqueue(bytes.slice(3)); controller.close() } })
    expect(await new Response(checkedStream(stream, strom, "bg")).text()).toBe(answer + note)
  })
})
