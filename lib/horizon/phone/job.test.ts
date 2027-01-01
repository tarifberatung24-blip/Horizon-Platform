import { describe, expect, it } from "vitest"
import { buildCallContext, detectPhoneTask, findPhoneNumbers, matchCase, normalizePhoneNumber, openPhoneCalls, phoneReportKey, phoneReportView, withoutBankData, matchOffer, type CaseMaterial } from "./job"

describe("detectPhoneTask", () => {
  it.each([
    "Обади се на Jobcenter и питай дали са получили документите",
    "Искам да се обадиш на инкасото и да поискаш разсрочване",
    "Ruf bitte beim Finanzamt an und frag nach dem Bescheid",
    "Kannst du die Krankenkasse anrufen?",
    "Позвони в Jobcenter и узнай срок",
    "Zadzwoń do Familienkasse i zapytaj o Kindergeld",
    "Sună la Jobcenter și întreabă de acte",
    "Please call the Ausländerbehörde and ask for an appointment",
  ])("takes a task: %s", (text) => expect(detectPhoneTask(text)).toBe(true))

  it.each([
    "Как да се обадя на Jobcenter?",
    "Wie kann ich dort anrufen?",
    "Bei Fragen rufen Sie uns bitte unter 030 1234567 an.",
    "Unsere Rufnummer ist 030 1234567",
    "My phone contract is too expensive",
    "Nu știu cum sună asta în germană",
    "Обясни ми писмото от инкасо",
    `Ruf an ${"x".repeat(700)}`,
  ])("leaves the rest to the chat: %s", (text) => expect(detectPhoneTask(text)).toBe(false))
})

describe("phone numbers", () => {
  it("accepts ordinary German numbers in every spelling", () => {
    for (const text of ["030 1234567", "+49 30 1234567", "0049 30 1234567", "+49 (0)30 123-4567", "(030) 1234567"]) expect(normalizePhoneNumber(text)).toBe("+49301234567")
    expect(normalizePhoneNumber("115")).toBe("115")
  })
  it("refuses paid, foreign and broken numbers", () => {
    for (const text of ["0900 1234567", "0137 1234567", "0180 5123456", "11833", "118", "+359 88 1234567", "12", "030 12", "100\nChannel: x", "abc"]) expect(normalizePhoneNumber(text), text).toBeNull()
  })
  it("reads the telephone of a letter, never the fax", () => {
    expect(findPhoneNumbers("Telefon: 030 1234567\nTelefax: 030 7654321\nFax 030 7654321\nTel. 0221 998877")).toEqual(["+49301234567", "+49221998877"])
  })
})

it("takes bank data and secrets out", () => {
  const clean = withoutBankData("IBAN DE89 3704 0044 0532 0130 00, Kontonummer: 532013000, PIN: 4711, Aktenzeichen 77-1234")
  expect(clean).not.toMatch(/3704|532013000|4711/)
  expect(clean).toContain("77-1234")
})

it("finds the case a task speaks about, whatever kind of case it is", () => {
  const cases = [
    { id: "a", title: "Писмо от Muster Inkasso", institution: "Muster Inkasso GmbH" },
    { id: "b", title: "Kindergeld", institution: "Familienkasse Nord" },
    { id: "c", title: "Strom", institution: "Muster Energie" },
  ]
  expect(matchCase("Обади се на Familienkasse за Kindergeld", cases)).toBe("b")
  expect(matchCase("Обади се на Muster Energie", cases)).toBe("c")
  expect(matchCase("Обади се на Muster", cases)).toBeNull()
  expect(matchCase("Обади се на зъболекаря", cases)).toBeNull()
  // Earlier calls leave cases whose titles are whole sentences; their everyday words must not hide the office.
  const earlier = [1, 2].map((n) => ({ id: `call${n}`, title: "Попитай дали са получили документите ми", institution: "Jobcenter Köln" }))
  expect(matchCase("Обади се на Muster Energie и попитай дали са получили плащането", [...earlier, ...cases])).toBe("c")
  expect(matchCase("Обади се на Jobcenter Köln дали са получили документите", earlier)).toBe("call1")
})

it("gives the call everything the case holds, without bank data", () => {
  const letter = { explanation: { senderName: "Jobcenter Köln", subject: "Unterlagen", deadline: "2027-01-08", meaning: "m" }, text: "Bitte senden Sie den Mietvertrag. IBAN DE89370400440532013000" }
  const material = {
    case: { title: "Jobcenter", institution: "Jobcenter Köln", deadline: "2027-01-08" },
    facts: [{ key: "Aktenzeichen", value: "123", confirmedAt: null }, { key: "ref", value: "0d26970a-cb73-5faa-bda0-e9fa08bfdfa5", confirmedAt: null }],
    letters: [letter],
    pages: ["Seite eins"],
    messages: [
      { role: "user", content: "Имам работа до 14 часа", idempotencyKey: null },
      { role: "assistant", content: "Стар отчет", idempotencyKey: phoneReportKey("old", { recording: false, retold: false }) },
    ],
  } as unknown as CaseMaterial
  const context = buildCallContext(material)
  for (const part of ["Stelle: Jobcenter Köln", "Aktenzeichen: 123 (vom Kunden nicht bestätigt)", "Mietvertrag", "Seite eins", "до 14 часа", "Стар отчет"]) expect(context).toContain(part)
  expect(context).not.toMatch(/DE89|0d26970a/)
})

it("knows open calls and reads reports back", () => {
  const audit = [
    { action: "phone_call_requested", metadata: { callId: "1", callee: "Amt", locale: "de" } },
    { action: "phone_call_requested", metadata: { callId: "2", callee: "Bank", locale: "bg" } },
    { action: "phone_call_finished", metadata: { callId: "1" } },
  ]
  expect(openPhoneCalls(audit)).toEqual([{ callId: "2", callee: "Bank", locale: "bg" }])
  expect(phoneReportView({ content: "t", idempotencyKey: phoneReportKey("1", { recording: true, retold: true }) })).toEqual({ callId: "1", text: "t", recording: true, retold: true, offers: [], vollmachtRequired: false, vollmachtEmail: "", vollmachtReason: "" })
  expect(phoneReportView({ content: "t", idempotencyKey: phoneReportKey("1", { recording: false, retold: false }) }, undefined, new Map([["1", { required: true, email: "v@muster.de", reason: "Vollmacht nötig" }]]))).toMatchObject({ vollmachtRequired: true, vollmachtEmail: "v@muster.de", vollmachtReason: "Vollmacht nötig" })
  expect(phoneReportView({ content: "t", idempotencyKey: "phone-report:1:recorded" })).toMatchObject({ recording: true, retold: false })
  expect(phoneReportView({ content: "t", idempotencyKey: "letter:1" })).toBeNull()
})

describe("choosing an offered time in words", () => {
  const offers = [{ date: "2027-01-14", time: "10:30", place: "" }, { date: "2027-01-15", time: "09:00", place: "" }, { date: "2027-01-19", time: "14:00", place: "" }]
  it.each([
    ["вторият", 1],
    ["първия час", 0],
    ["последният", 2],
    ["петък", 1],
    ["10:30", 0],
    ["19.01", 2],
    ["den zweiten bitte", 1],
    ["Donnerstag passt", 0],
  ])("takes %s", (message, index) => {
    expect(matchOffer(message, offers)).toBe(offers[index])
  })
  it.each(["да", "не мога в петък", "колко струва?", "петък след обяд", "какво писаха за 15 януари"])("leaves %s to the chat", (message) => {
    expect(matchOffer(message, offers)).toBeNull()
  })
})
